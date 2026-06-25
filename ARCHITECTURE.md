# Architecture

## What I built it with, and why

| Decision | Choice | Reasoning |
|----------|--------|-----------|
| Frontend | Next.js + React + TypeScript | Static export, zero-config Vercel deploy, types catch coordinate/data bugs early. |
| Rendering | **deck.gl** in an `OrthographicView` | The dataset is fundamentally "lots of 2D points and paths over an image." deck.gl ships exactly the layers I need (`BitmapLayer`, `TripsLayer`, `HeatmapLayer`, `IconLayer`), is GPU-accelerated, and `TripsLayer` gives time-based path animation almost for free. |
| Styling | Tailwind CSS | Fast, consistent dark UI suited to a map tool. |
| Data pipeline | Python + PyArrow | The data is Parquet; PyArrow reads it natively. Pre-processing offline keeps the client dumb and fast. |
| Backend | **None** | See below. |
| Hosting | Vercel | One repo → one URL. |

## Data flow

```
player_data/February_*/*.nakama-0   (1,243 Parquet files)
        │
        │  pipeline/process.py  (offline, run once)
        │   • read each file with PyArrow
        │   • decode `event` bytes → string
        │   • classify human vs bot from user_id
        │   • group rows by match_id; split position vs discrete events
        │   • normalise ts → t ∈ [0,1] per match
        ▼
public/data/index.json          (catalogue: maps, dates, per-match summaries → filters)
public/data/maps/<Map>.json     (per-map: every match's player paths + events, world x/z)
        │
        │  fetch() in the browser (static, cached per map)
        ▼
src/app/page.tsx     builds "scene geometry": world (x,z) → pixel via src/lib/coords.ts
        ▼
src/components/MapView.tsx   deck.gl layers render onto the minimap BitmapLayer
```

**Why no backend / no client-side Parquet:** the entire dataset is ~89k rows and
compresses to ~2.5 MB of JSON. Pre-baking it offline means the browser never
touches Parquet, there's nothing to keep running, and hosting is a static deploy.
The per-map files are loaded lazily (and cached) so the initial page is light.

The pipeline deliberately keeps **raw world `x`/`z`** in the JSON rather than
pre-computed pixels — the world→pixel transform stays in one documented place
(`src/lib/coords.ts`) and the data stays resolution-independent.

## Coordinate mapping (the tricky part)

Each event has world coordinates `(x, y, z)`. `y` is **elevation** and is ignored
for a top-down map — only `(x, z)` matter. Each map has a `scale` and an origin
`(originX, originZ)`; minimaps are 1024×1024.

```
u  = (x - originX) / scale        // 0..1 across the map, west→east
v  = (z - originZ) / scale        // 0..1 across the map, south→north
px = u * 1024
py = (1 - v) * 1024               // Y is flipped: image origin is top-left
```

The `(1 - v)` flip is the part that's easy to get wrong: world `z` grows
"north", but image pixels grow downward, so the v axis must be inverted.

**How I verified it was right** (not just plausible): I rendered single-match
player paths over the detailed minimap and confirmed the paths run **along the
roads**, and that the traffic heatmap lights up the **landmass** and stays dark
over the sea. A wrong axis flip would mirror the paths off the roads / put
traffic in the water. I also checked the dataset's worked example
(`AmbroseValley (-301.45, -355.55) → (78, 890)`) and that every map's `(x,z)`
range falls inside `u,v ∈ [0,1]`.

deck.gl's `OrthographicView` is configured with `flipY: true` so these top-left
pixel coordinates are used directly as world positions, and the `BitmapLayer`
covers `[0, 1024, 1024, 0]`.

## Event markers

Markers use the three supplied icons (chest / skull / cross). The source jpg is
black-on-cream, which won't tint, so `pipeline/generate_icons.py` converts it
into **two** transparent alpha-mask atlases: `markers_fill.png` (solid
silhouette, interior flood-filled) and `markers_line.png` (the outline/detail
strokes). Two stacked `IconLayer`s render them with `mask: true` — the fill
tinted with the event colour and the outline tinted with a darker shade — so each
marker reads as a filled icon with a darker outline. The encoding is **shape =
what happened, colour = who was involved**:

| Icon | Event | Colour |
|------|-------|--------|
| 🪙 chest | `Loot` | yellow |
| 💀 skull | `Kill` / `BotKill` | red (vs human) / orange (vs bot) |
| ✖ cross | `Killed` / `BotKilled` | red (by human) / orange (by bot) |
| ✖ cross | `KilledByStorm` | purple |

## Custom data (local upload)

A Level Designer can drop in a fresh `.nakama-0` file without any redeploy. The
file is parsed **entirely in the browser** with `hyparquet` (a pure-JS parquet
reader) — nothing is uploaded to a server. `src/lib/parseUpload.ts` reproduces
the pipeline's logic (bot detection, position vs. event split, per-match time
normalisation) and the result is merged into the in-memory dataset as a synthetic
`Custom` day on the matching map. The extension is irrelevant — files are
validated by actually parsing them and checking the schema, are size-limited
(25 MB), and surface a clear error if they aren't valid telemetry. This keeps the
"no backend" design while still supporting ad-hoc exploration of new telemetry.

## Time / playback

`ts` is stored as milliseconds but is **not wall-clock time** — each match spans
only ~0.3–0.5 s of `ts`, with ~5 ms between position samples, and every match has
its own epoch. So I treat `ts` purely as an **ordering key**: the pipeline
normalises it per match to `t ∈ [0,1]`. The timeline plays `t` from 0→1 over a
fixed wall-clock duration (speed-adjustable), which works regardless of the odd
underlying timestamps. `TripsLayer` uses `t` as its timestamps and the scrubber
drives `currentTime`; markers are shown once `t ≤ current`.

For a single selected match the timeline shows the **real recorded telemetry
time** (the pipeline carries each match's `ts` span as `dur` ms) as a
`m:ss.mmm` clock — honest about the sub-second spans rather than inventing a fake
minutes-long duration. The aggregate (multi-match) view falls back to a
percentage, since each match has its own duration.

## Assumptions where the data was ambiguous

| Ambiguity | How I handled it |
|-----------|------------------|
| Bot vs human signal | The README says bots emit `BotPosition`, but I found **numeric (bot) user_ids emitting plain `Position`**. So I classify strictly on `user_id` format (UUID = human, numeric = bot), which is the canonical, reliable signal. |
| `ts` meaning | Treated as a per-match ordering key, not seconds (see above). Documented in the UI as "match-normalised time." |
| Matches with no bot telemetry | 744/796 matches contain only the human's file; bots there appear only via `BotKill`/`BotKilled` events. The tool shows bot **paths** only for matches that actually recorded `BotPosition`, and bot **kills/deaths** everywhere — both are accurate to the data. |
| "Multiple humans per match" | The README implies many humans per match, but in practice 778/796 matches have exactly one human. The tool doesn't assume multi-human matches; it just renders whoever is there. |
| `event` stored as bytes | Decoded with `.decode('utf-8')` in the pipeline. |
| Feb 14 partial day | Kept as-is and labelled; no special handling needed. |
| Off-map / clamped points | A few points fall slightly outside `u,v ∈ [0,1]`; they render just off the image edge rather than being dropped, so counts stay honest. |

## Major trade-offs

| Considered | Chose | Why |
|-----------|-------|-----|
| Query Parquet in-browser (DuckDB-WASM) vs pre-baked JSON | **Pre-baked JSON** | Dataset is tiny; avoids shipping a WASM engine and keeps load instant. |
| Real backend/API vs static | **Static** | No live data, no auth, no compute needed — a backend would be pure overhead. |
| Pre-compute pixel coords vs keep world coords | **Keep world coords** | One documented transform, resolution-independent, easier to audit. |
| One big JSON vs per-map files | **Per-map files + small index** | Lazy-load only the selected map; initial payload stays ~130 KB. |
| Leaflet / Mapbox vs deck.gl | **deck.gl** | Native non-geographic ortho view + `TripsLayer` animation + GPU heatmaps fit this exactly. |
| Plotting every position point vs downsampling | **Keep all (rounded)** | Samples are already sparse (~40–140/player); full fidelity, still small. |
