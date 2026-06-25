"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Sidebar, { type Stats } from "@/components/Sidebar";
import Timeline from "@/components/Timeline";
import { worldToPixel } from "@/lib/coords";
import { eventCategory } from "@/lib/colors";
import {
  parseUploadedFiles,
  CUSTOM_DATE,
  type ParsedUpload,
} from "@/lib/parseUpload";
import type {
  IndexData,
  MapData,
  MatchData,
  MatchSummary,
  EventCategory,
  HeatmapMode,
  EventType,
} from "@/lib/types";
import type { ScenefPlayer, SceneEvent } from "@/components/MapView";

// deck.gl touches `window`, so load the map only on the client.
const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#0a0e16] text-slate-500">
      Loading map…
    </div>
  ),
});

const ALL_CATEGORIES: EventCategory[] = ["kill", "death", "storm", "loot"];
const BASE_DURATION = 12; // seconds for a full 0→1 playback at 1x

export default function Home() {
  const [index, setIndex] = useState<IndexData | null>(null);
  const [selectedMap, setSelectedMap] = useState("AmbroseValley");
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [loadingMap, setLoadingMap] = useState(false);
  const mapCache = useRef<Record<string, MapData>>({});

  const [selectedDate, setSelectedDate] = useState("all");
  const [selectedMatch, setSelectedMatch] = useState("all");
  const [playerFilter, setPlayerFilter] = useState<"all" | "humans" | "bots">(
    "all",
  );

  const [showPaths, setShowPaths] = useState(false);
  const [showEvents, setShowEvents] = useState(true);
  const [enabledCategories, setEnabledCategories] = useState<Set<EventCategory>>(
    new Set(ALL_CATEGORIES),
  );
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>("traffic");

  const [time, setTime] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [resetSignal, setResetSignal] = useState(0);

  // Locally-uploaded data (parsed in-browser, never sent anywhere).
  const [customByMap, setCustomByMap] = useState<
    Record<string, Record<string, MatchData>>
  >({});
  const [customSummaries, setCustomSummaries] = useState<MatchSummary[]>([]);
  const [customInfo, setCustomInfo] = useState<{
    files: number;
    rows: number;
    maps: string[];
  } | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // --- load index ---
  useEffect(() => {
    fetch("data/index.json")
      .then((r) => r.json())
      .then((d: IndexData) => setIndex(d))
      .catch(() => setIndex(null));
  }, []);

  // --- load per-map data (cached) ---
  useEffect(() => {
    let cancelled = false;
    if (mapCache.current[selectedMap]) {
      setMapData(mapCache.current[selectedMap]);
      return;
    }
    setLoadingMap(true);
    setMapData(null);
    fetch(`data/maps/${selectedMap}.json`)
      .then((r) => r.json())
      .then((d: MapData) => {
        if (cancelled) return;
        mapCache.current[selectedMap] = d;
        setMapData(d);
      })
      .finally(() => !cancelled && setLoadingMap(false));
    return () => {
      cancelled = true;
    };
  }, [selectedMap]);

  // --- playback animation ---
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      if (last != null) {
        const dt = (now - last) / 1000;
        setTime((t) => {
          const nt = t + (dt * speed) / BASE_DURATION;
          if (nt >= 1) {
            setPlaying(false);
            return 1;
          }
          return nt;
        });
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  // Reset map-specific selections when switching maps.
  const handleMap = useCallback((m: string) => {
    setSelectedMap(m);
    setSelectedDate("all");
    setSelectedMatch("all");
    setTime(1);
    setPlaying(false);
  }, []);

  // Changing day always returns to the aggregate (all matches that day) view.
  const handleDate = useCallback((d: string) => {
    setSelectedDate(d);
    setSelectedMatch("all");
    setShowPaths(false);
    setHeatmapMode("traffic");
    setTime(1);
    setPlaying(false);
  }, []);

  // A single match is best read as individual paths; the aggregate view is best
  // read as a heatmap. Switch sensible defaults to match the user's intent.
  const handleMatch = useCallback((m: string) => {
    setSelectedMatch(m);
    if (m !== "all") {
      setShowPaths(true);
      setHeatmapMode("off");
    } else {
      setShowPaths(false);
      setHeatmapMode("traffic");
    }
    setTime(1);
    setPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    setPlaying((p) => {
      if (!p && time >= 1) setTime(0); // restart from the top
      return !p;
    });
  }, [time]);

  const onScrub = useCallback((t: number) => {
    setPlaying(false);
    setTime(t);
  }, []);

  const toggleCategory = useCallback((c: EventCategory) => {
    setEnabledCategories((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }, []);

  // Parse uploaded .nakama-0 file(s) locally and surface them as a "Custom" day.
  const handleUpload = useCallback(
    async (files: File[]) => {
      if (!files.length || !index) return;
      setUploading(true);
      setCustomError(null);
      try {
        const known = new Set(index.maps.map((m) => m.id));
        const parsed: ParsedUpload = await parseUploadedFiles(files, known);
        setCustomByMap((prev) => {
          const next = { ...prev };
          for (const [map, matches] of Object.entries(parsed.byMap)) {
            next[map] = { ...(next[map] ?? {}), ...matches };
          }
          return next;
        });
        setCustomSummaries((prev) => {
          const ids = new Set(parsed.summaries.map((s) => s.id));
          return [...prev.filter((s) => !ids.has(s.id)), ...parsed.summaries];
        });
        setCustomInfo({
          files: parsed.files,
          rows: parsed.rows,
          maps: parsed.maps,
        });
        // Jump to the uploaded data.
        if (parsed.maps[0]) setSelectedMap(parsed.maps[0]);
        setSelectedDate(CUSTOM_DATE);
        setSelectedMatch("all");
        setShowPaths(false);
        setHeatmapMode("traffic");
        setTime(1);
        setPlaying(false);
      } catch (e) {
        setCustomError(e instanceof Error ? e.message : "Failed to parse file.");
      } finally {
        setUploading(false);
      }
    },
    [index],
  );

  const clearCustom = useCallback(() => {
    setCustomByMap({});
    setCustomSummaries([]);
    setCustomInfo(null);
    setCustomError(null);
    setSelectedDate("all");
    setSelectedMatch("all");
  }, []);

  const dates = useMemo(() => {
    if (!index) return [];
    return customSummaries.length ? [...index.dates, CUSTOM_DATE] : index.dates;
  }, [index, customSummaries.length]);

  // matches for the current map + date (drives the match dropdown).
  const matchesForFilter = useMemo(() => {
    if (!index) return [];
    const inScope = (m: MatchSummary) =>
      m.map === selectedMap &&
      (selectedDate === "all" || m.date === selectedDate);
    const custom = customSummaries.filter(inScope);
    const base = index.matches.filter(inScope);
    return [...custom, ...base];
  }, [index, selectedMap, selectedDate, customSummaries]);

  // --- build scene geometry (world -> pixel), independent of timeline ---
  const scene = useMemo(() => {
    const players: ScenefPlayer[] = [];
    const events: SceneEvent[] = [];
    const traffic: [number, number][] = [];
    const kills: [number, number][] = [];
    const deaths: [number, number][] = [];
    const loot: [number, number][] = [];
    const cfg =
      mapData?.config ?? index?.maps.find((m) => m.id === selectedMap)?.config;
    if (!cfg) return { players, events, traffic, kills, deaths, loot };

    const allMatches: Record<string, MatchData> = {
      ...(mapData?.matches ?? {}),
      ...(customByMap[selectedMap] ?? {}),
    };

    for (const [mid, match] of Object.entries(allMatches)) {
      if (selectedDate !== "all" && match.date !== selectedDate) continue;
      if (selectedMatch !== "all" && mid !== selectedMatch) continue;

      for (const pl of match.players) {
        if (playerFilter === "humans" && pl.bot) continue;
        if (playerFilter === "bots" && !pl.bot) continue;

        const pixels = pl.path.map(
          (pt) => worldToPixel(pt[1], pt[2], cfg) as [number, number],
        );
        if (pixels.length) {
          players.push({
            id: pl.id,
            bot: pl.bot,
            matchId: mid,
            path: pixels,
            timestamps: pl.path.map((pt) => pt[0]),
          });
          for (const px of pixels) traffic.push(px);
        }

        for (const ev of pl.events) {
          const pos = worldToPixel(ev.x, ev.z, cfg) as [number, number];
          const cat = eventCategory(ev.type as EventType);
          events.push({
            type: ev.type,
            category: cat,
            t: ev.t,
            bot: pl.bot,
            position: pos,
            matchId: mid,
          });
          if (cat === "kill") kills.push(pos);
          else if (cat === "death" || cat === "storm") deaths.push(pos);
          else if (cat === "loot") loot.push(pos);
        }
      }
    }
    return { players, events, traffic, kills, deaths, loot };
  }, [
    mapData,
    index,
    customByMap,
    selectedMap,
    selectedDate,
    selectedMatch,
    playerFilter,
  ]);

  // Real recorded duration (ms) of the selected match — drives the clock when a
  // single match is in view. Null for the aggregate view (durations differ).
  const activeDurationMs = useMemo(() => {
    if (selectedMatch === "all") return null;
    const m =
      mapData?.matches?.[selectedMatch] ??
      customByMap[selectedMap]?.[selectedMatch];
    return m?.dur ?? null;
  }, [selectedMatch, mapData, customByMap, selectedMap]);

  const heatmapPoints = useMemo(() => {
    switch (heatmapMode) {
      case "traffic":
        return scene.traffic;
      case "kills":
        return scene.kills;
      case "deaths":
        return scene.deaths;
      case "loot":
        return scene.loot;
      default:
        return [];
    }
  }, [heatmapMode, scene]);

  const stats: Stats = useMemo(() => {
    let humans = 0,
      bots = 0,
      kills = 0,
      deaths = 0,
      storm = 0,
      loot = 0;
    for (const pl of scene.players) pl.bot ? bots++ : humans++;
    for (const e of scene.events) {
      if (e.category === "kill") kills++;
      else if (e.category === "death") deaths++;
      else if (e.category === "storm") storm++;
      else if (e.category === "loot") loot++;
    }
    return {
      players: scene.players.length,
      humans,
      bots,
      kills,
      deaths,
      storm,
      loot,
      positions: scene.traffic.length,
    };
  }, [scene]);

  if (!index) {
    return (
      <main className="flex h-screen w-screen items-center justify-center bg-[#0a0e16] text-slate-400">
        Loading dataset…
      </main>
    );
  }

  return (
    <main className="flex h-screen w-screen flex-col overflow-hidden bg-[#0a0e16]">
      <header className="grid h-14 shrink-0 grid-cols-3 items-center border-b border-slate-800 bg-[#0d121c] px-5">
        <div className="flex items-center gap-2.5 justify-self-start">
          <Image
            src="/lila_logo.png"
            alt="LILA logo"
            width={30}
            height={30}
            className="opacity-90"
            priority
          />
          <span className="hidden text-sm text-slate-400 sm:inline">
            Player Journey Explorer
          </span>
        </div>
        <h1 className="justify-self-center text-lg font-bold tracking-[0.2em] text-white">
          LILA BLACK
        </h1>
        <span className="justify-self-end font-mono text-[11px] text-slate-500">
          {index.stats.matches.toLocaleString()} matches ·{" "}
          {index.stats.files.toLocaleString()} files · {index.stats.maps} maps
        </span>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
        index={index}
        loading={loadingMap}
        selectedMap={selectedMap}
        onMap={handleMap}
        dates={dates}
        selectedDate={selectedDate}
        onDate={handleDate}
        matches={matchesForFilter}
        selectedMatch={selectedMatch}
        onMatch={handleMatch}
        playerFilter={playerFilter}
        onPlayerFilter={setPlayerFilter}
        showPaths={showPaths}
        onShowPaths={setShowPaths}
        showEvents={showEvents}
        onShowEvents={setShowEvents}
        enabledCategories={enabledCategories}
        onToggleCategory={toggleCategory}
        heatmapMode={heatmapMode}
        onHeatmap={setHeatmapMode}
        stats={stats}
        onResetView={() => setResetSignal((s) => s + 1)}
        onUploadFiles={handleUpload}
        uploading={uploading}
        customInfo={customInfo}
        customError={customError}
        onClearCustom={clearCustom}
      />

      <div className="flex flex-1 flex-col">
        <div className="relative flex-1">
          {mapData && (
            <MapView
              config={mapData.config}
              players={scene.players}
              events={scene.events}
              heatmapPoints={heatmapPoints}
              heatmapMode={heatmapMode}
              showPaths={showPaths}
              showEvents={showEvents}
              enabledCategories={enabledCategories}
              time={time}
              resetSignal={resetSignal}
            />
          )}
        </div>
        <Timeline
          time={time}
          playing={playing}
          speed={speed}
          durationMs={activeDurationMs}
          onScrub={onScrub}
          onTogglePlay={togglePlay}
          onSpeed={setSpeed}
          disabled={!showPaths && !showEvents}
        />
        </div>
      </div>
    </main>
  );
}
