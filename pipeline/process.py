"""
LILA BLACK — Player Journey ETL
================================
Reads the raw Apache Parquet telemetry shipped in ``player_data/`` and emits
compact JSON that the Next.js frontend loads statically (no runtime backend).

Output (written to ``public/data/``):
  index.json          – lightweight catalogue used to build filters
  maps/<MapId>.json   – everything needed to render one map: per-match player
                        paths (normalised time + world x/z) and discrete events.

Coordinate mapping is intentionally NOT baked into pixels here — the frontend
does it (see src/lib/coords.ts) so the transform stays transparent and the JSON
stays resolution-independent. We only carry raw world (x, z).

Run:
    python pipeline/process.py
"""

from __future__ import annotations
import os, glob, json, shutil
from collections import defaultdict

import pyarrow.parquet as pq

# ---------------------------------------------------------------------------
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "player_data")
OUT = os.path.join(ROOT, "public", "data")
MINIMAP_SRC = os.path.join(RAW, "minimaps")
MINIMAP_DST = os.path.join(ROOT, "public", "minimaps")

DAYS = ["February_10", "February_11", "February_12", "February_13", "February_14"]

# Map configuration straight from the dataset README. scale + origin define the
# world->minimap transform; images are 1024x1024.
MAP_CONFIG = {
    "AmbroseValley": {"scale": 900,  "originX": -370, "originZ": -473,
                      "image": "/minimaps/AmbroseValley_Minimap.png", "imgW": 1024, "imgH": 1024},
    "GrandRift":     {"scale": 581,  "originX": -290, "originZ": -290,
                      "image": "/minimaps/GrandRift_Minimap.png",     "imgW": 1024, "imgH": 1024},
    "Lockdown":      {"scale": 1000, "originX": -500, "originZ": -500,
                      "image": "/minimaps/Lockdown_Minimap.jpg",      "imgW": 1024, "imgH": 1024},
}

POSITION_EVENTS = {"Position", "BotPosition"}


def is_bot(user_id: str) -> bool:
    """Canonical bot test: humans have UUID ids (contain '-'), bots are numeric.

    NOTE: we deliberately key off user_id, NOT the event name. The data contains
    bot user_ids that emit plain 'Position' events, so event name is unreliable.
    """
    return "-" not in str(user_id)


def decode_event(v):
    return v.decode("utf-8") if isinstance(v, (bytes, bytearray)) else str(v)


def load_file(fp):
    df = pq.read_table(fp).to_pandas()
    df["event"] = df["event"].apply(decode_event)
    return df


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, "maps"), exist_ok=True)
    os.makedirs(MINIMAP_DST, exist_ok=True)

    # copy minimaps into public/
    for name in os.listdir(MINIMAP_SRC):
        shutil.copy2(os.path.join(MINIMAP_SRC, name), os.path.join(MINIMAP_DST, name))

    # map -> match_id -> match record
    maps_data: dict = {m: {"map": m, "config": cfg, "matches": {}}
                       for m, cfg in MAP_CONFIG.items()}

    index_matches = []
    seen_match_in_index = {}

    n_files = 0
    for day in DAYS:
        folder = os.path.join(RAW, day)
        if not os.path.isdir(folder):
            continue
        for fp in glob.glob(os.path.join(folder, "*")):
            base = os.path.basename(fp)
            if base.lower().endswith(".md") or base.startswith("."):
                continue
            try:
                df = load_file(fp)
            except Exception as e:
                print(f"  skip {base}: {e}")
                continue
            if len(df) == 0:
                continue
            n_files += 1

            user_id = str(df["user_id"].iloc[0])
            match_id = str(df["match_id"].iloc[0])
            map_id = str(df["map_id"].iloc[0])
            if map_id not in maps_data:
                print(f"  unknown map {map_id} in {base}")
                continue

            bot = is_bot(user_id)

            # Normalise time PER MATCH later; first stash raw ms.
            ms = df["ts"].astype("int64").to_numpy()  # already milliseconds

            match = maps_data[map_id]["matches"].setdefault(
                match_id, {"date": day, "players": [], "_tmin": None, "_tmax": None})

            tmin, tmax = int(ms.min()), int(ms.max())
            match["_tmin"] = tmin if match["_tmin"] is None else min(match["_tmin"], tmin)
            match["_tmax"] = tmax if match["_tmax"] is None else max(match["_tmax"], tmax)

            path = []      # [ms, x, z] (normalised to t after match span known)
            events = []    # {type, ms, x, z}
            for ev, x, z, t in zip(df["event"].to_numpy(), df["x"].to_numpy(),
                                   df["z"].to_numpy(), ms):
                if ev in POSITION_EVENTS:
                    path.append([int(t), round(float(x), 1), round(float(z), 1)])
                else:
                    events.append({"type": ev, "ms": int(t),
                                   "x": round(float(x), 1), "z": round(float(z), 1)})

            match["players"].append({
                "id": user_id, "bot": bot,
                "_path": path, "_events": events,
            })

    # Second pass: normalise time per match, finalise structures, build index.
    for map_id, mdata in maps_data.items():
        for match_id, match in mdata["matches"].items():
            span = (match["_tmax"] - match["_tmin"]) or 1
            base = match["_tmin"]
            counts = defaultdict(int)
            humans = bots = 0
            for p in match["players"]:
                if p["bot"]:
                    bots += 1
                else:
                    humans += 1
                norm_path = [[round((t - base) / span, 4), x, z] for t, x, z in p["_path"]]
                norm_events = []
                for e in p["_events"]:
                    counts[e["type"]] += 1
                    norm_events.append({"type": e["type"],
                                        "t": round((e["ms"] - base) / span, 4),
                                        "x": e["x"], "z": e["z"]})
                p["path"] = norm_path
                p["events"] = norm_events
                del p["_path"]
                del p["_events"]
            # Real recorded telemetry duration of the match, in milliseconds.
            match["dur"] = match["_tmax"] - match["_tmin"]
            del match["_tmin"]
            del match["_tmax"]

            index_matches.append({
                "id": match_id, "map": map_id, "date": match["date"],
                "humans": humans, "bots": bots, "players": humans + bots,
                "dur": match["dur"],
                "events": dict(counts),
            })

        out_path = os.path.join(OUT, "maps", f"{map_id}.json")
        with open(out_path, "w") as f:
            json.dump(mdata, f, separators=(",", ":"))
        size_mb = os.path.getsize(out_path) / 1e6
        print(f"  wrote {map_id}.json  ({len(mdata['matches'])} matches, {size_mb:.2f} MB)")

    index = {
        "maps": [{"id": m, "config": cfg} for m, cfg in MAP_CONFIG.items()],
        "dates": sorted({mm["date"] for mm in index_matches}),
        "matches": sorted(index_matches, key=lambda x: (x["map"], x["date"], x["id"])),
        "stats": {
            "files": n_files,
            "matches": len(index_matches),
            "maps": len(MAP_CONFIG),
        },
    }
    with open(os.path.join(OUT, "index.json"), "w") as f:
        json.dump(index, f, separators=(",", ":"))
    print(f"  wrote index.json ({len(index_matches)} matches, {n_files} files)")
    print("Done.")


if __name__ == "__main__":
    main()
