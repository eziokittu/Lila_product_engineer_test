# LILA BLACK — Player Journey Explorer

A web tool for LILA BLACK Level Designers to **see** how players move through the
maps: where they walk, where they fight, where they loot, and which parts of the
map get ignored — built from 5 days of production telemetry.

> **Live demo:** _<DEPLOYED_URL_GOES_HERE>_

![screenshot](docs/screenshot.png)

---

## What it does

- **Player journeys** drawn on the correct minimap, with world coordinates
  mapped to pixels per the dataset spec.
- **Humans vs bots** are visually distinct: bright sky-blue paths for humans,
  muted slate for bots.
- **Event markers** use icons — 🪙 chest (loot), 💀 skull (kills), ✖ cross
  (deaths) — where **shape = what happened** and **colour = who was involved**
  (red = vs a human, orange = vs a bot, yellow = loot, purple = storm).
- **Filtering** by map, day, and individual match.
- **Timeline playback** — scrub or press play to watch a match draw itself in,
  with 0.5×–4× speed.
- **Heatmaps** for traffic (where players go), kill zones, death zones, and loot.
- **Custom data upload** — drop in any parquet telemetry file (extension
  ignored — `.nakama-0`, `.nakama-1`, `.parquet`, …) and it's parsed locally in
  your browser (via `hyparquet`, no server, no DB) and added as a "Custom" day.
  Size-limited and schema-validated, with a clear error for invalid files.
- **Pan / zoom** with a one-click *Reset view*, and a live stat panel for the
  current selection.

## Tech stack

| Layer | Choice | Why |
|-------|--------|-----|
| Frontend | **Next.js (App Router) + React + TypeScript** | Fast static export, first-class Vercel hosting. |
| Styling | **Tailwind CSS** | Quick, consistent dark UI. |
| Rendering | **deck.gl** (`OrthographicView`) | GPU layers purpose-built for this: `TripsLayer` (animated paths), `HeatmapLayer`, `ScatterplotLayer`, `BitmapLayer`. Handles tens of thousands of points smoothly. |
| Data pipeline | **Python + PyArrow** | Reads the raw Parquet, decodes, detects bots, and emits compact JSON. |
| In-browser parsing | **hyparquet** | Pure-JS parquet reader for the local "Custom data" upload — no server needed. |
| Hosting | **Vercel** | Static site, instant shareable link. |

There is **no runtime backend** — the Python pipeline pre-bakes the data into
static JSON that the browser loads directly. The whole dataset is small
(~2.5 MB of JSON), so this is the simplest robust design. See
[ARCHITECTURE.md](ARCHITECTURE.md) for the full rationale and the
coordinate-mapping walkthrough.

---

## Setup

### Prerequisites
- Node.js 18+
- Python 3.10+ (only needed to regenerate the data)

### 1. Install dependencies
```bash
npm install
```

### 2. (Optional) Regenerate the processed data
The processed JSON is already committed under `public/data/`, so this is only
needed if you change the pipeline or the raw data. The raw Parquet lives in
`player_data/`.

```bash
pip install pyarrow pandas pillow
python pipeline/process.py        # parquet -> JSON + copy minimaps
python pipeline/generate_icons.py # build the tintable marker icon atlas
```
`process.py` reads `player_data/February_*/` + `player_data/minimaps/` and writes
`public/data/index.json`, `public/data/maps/<Map>.json`, and copies the minimaps
into `public/minimaps/`. `generate_icons.py` turns `pipeline/assets/minimap_icons.jpg`
into `public/icons/markers_fill.png` + `markers_line.png` (transparent alpha-mask
atlases deck.gl can tint).

### 3. Run locally
```bash
npm run dev      # http://localhost:3000
```

### 4. Build
```bash
npm run build && npm start
```

### Environment variables
**None.** The app is fully static and reads its data from `public/data/`.

---

## How to use it

1. Pick a **map** (top-left). The traffic heatmap loads by default.
2. Narrow to a **day** and/or a single **match**.
3. Selecting a single match auto-enables **player paths** — hit **▶ Play** on the
   timeline (bottom) to watch the match unfold, or drag the scrubber.
4. Toggle **layers** (paths, event markers + per-type) and switch the
   **heatmap** between Traffic / Kills / Deaths / Loot.
5. Use the **Players** filter to isolate humans or bots.

---

## Repository layout
```
pipeline/process.py        # Parquet -> JSON ETL
pipeline/generate_icons.py # build marker icon atlases
pipeline/assets/           # source art for the pipeline (marker icons)
public/data/               # generated JSON (committed)
public/minimaps/           # minimap images served to the browser
public/icons/              # generated marker atlases
public/lila_logo.png       # brand logo (header)
src/lib/                   # coords mapping, types, colours, upload parser
src/components/            # MapView (deck.gl), Sidebar, Timeline
src/app/                   # Next.js page, layout, favicon
player_data/               # raw source data (input to the pipeline)
ARCHITECTURE.md            # design + coordinate-mapping writeup
INSIGHTS.md                # three things the tool revealed about the game
```
