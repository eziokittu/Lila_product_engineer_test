# Three things I learned about the game using the tool

All numbers below come from the 5-day dataset (Feb 10–14, 2026; 1,243 player
files, 796 matches, ~89k events) and are reproducible in the tool via the
filters/heatmaps named in each section.

---

## 1. Players only use ~half the map — there's a strong central funnel

**What caught my eye:** with the **Traffic heatmap** on AmbroseValley, movement
is a dense blob through the middle and a handful of corridors; whole edges and
corners of the landmass are black.

**The evidence (32×32 grid over the map):**

| Map | Cells with *any* traffic | Traffic held by the hottest 10% of cells |
|-----|--------------------------|------------------------------------------|
| AmbroseValley | **43%** | **63%** |
| GrandRift | 37% | 63% |
| Lockdown | 33% | **71%** |

So on the flagship map **57% of grid cells see zero player movement**, and a tiny
sliver of the map absorbs most of it. Loot exists in dead zones too (257 loot
cells on AmbroseValley vs 443 trafficked cells), so players are walking *past*
content.

**Actionable?** Yes.
- **Metrics affected:** map-coverage %, average path length, time-to-first-fight,
  loot pickup rate in cold zones.
- **Actions:** pull objectives/high-value loot/extraction points outward to pull
  players into cold zones; or shrink/redesign the unused edges so the playable
  space matches actual play; bias the storm's start edge to push flow through
  under-used corridors.

**Why a level designer should care:** dead space is wasted authoring effort and
makes the map feel emptier than it is. Either make the quiet areas worth visiting
or reclaim them — and verify the fix by re-checking the traffic heatmap.

---

## 2. It's a PvE game in practice — almost no player-vs-player combat

**What caught my eye:** switching the **Kills heatmap** + **Players: bots**
filter shows combat scattered across the map, but turning to human-vs-human
fights, there's essentially nothing.

**The evidence (all matches):**

| Outcome | Count |
|---------|-------|
| Human kills a **bot** (`BotKill`) | **2,415** |
| Human killed **by a bot** (`BotKilled`) | 700 |
| Human kills a **human** (`Kill`) | **3** |
| Human killed **by a human** (`Killed`) | 3 |

**99.9% of all kills are against bots.** The reason is structural: **778 of 796
matches contain exactly one human player** (avg 0.98 humans/match), so there's
rarely another human to fight.

**Actionable?** Yes.
- **Metrics affected:** human-encounter rate per match, match fill rate,
  matchmaking wait vs. lobby size, bot-difficulty win/death ratio (currently
  ~3.4 bot kills per bot death).
- **Actions:** if PvP tension is a design goal, fix matchmaking/lobby sizing to
  put humans in the same match; if PvE-vs-bots is the intended core loop, tune
  bot density, placement, and difficulty deliberately rather than as filler.

**Why a level designer should care:** sightlines, choke points, and cover should
be tuned for the encounters that *actually happen* (player-vs-bot ambushes near
loot), not for a PvP meta that the data shows isn't occurring.

---

## 3. The storm — the game's core pressure mechanic — almost never bites

**What caught my eye:** `KilledByStorm` is one of only 8 event types, yet the
**Deaths heatmap** is overwhelmingly combat; storm deaths are a tiny scatter.

**The evidence:**
- **39 storm deaths across 796 matches = 0.05 per match** — roughly 1 player in
  20 matches dies to the storm.
- For comparison, bots kill humans **700** times. Players are ~18× more likely to
  die to a bot than to the storm.

For an extraction shooter whose central tension is "a one-directional storm
forces you to move and extract before it consumes you," the storm is currently a
non-threat — players are comfortably outrunning or beating it.

**Actionable?** Yes.
- **Metrics affected:** storm-death rate, average extraction time vs. storm
  arrival, % of map still reachable late-match, late-game pacing.
- **Actions:** increase storm speed or damage, tighten the final safe zone, or
  start the storm earlier/closer so the "beat the storm" fantasy actually
  creates decisions; then watch storm-death rate move toward an intended target.

**Why a level designer should care:** the storm is the clock that drives map flow
and forces routing decisions. If it never pressures players, late-game layout,
extraction placement, and rotation timing are all being designed against a threat
that isn't real — and the map plays slower and safer than intended.
