"use client";

import type {
  IndexData,
  MatchSummary,
  EventCategory,
  HeatmapMode,
} from "@/lib/types";
import {
  CATEGORY_COLOR,
  EVENT_COLOR,
  ICON_INDEX,
  rgbCss,
  type RGB,
  type IconName,
} from "@/lib/colors";

/** A marker icon (chest/skull/cross) tinted via CSS mask of the atlas. */
function IconBadge({ icon, color }: { icon: IconName; color: RGB }) {
  const pos = `${ICON_INDEX[icon] * 50}% 0`;
  return (
    <span
      aria-hidden
      className="inline-block h-3.5 w-3.5 shrink-0"
      style={{
        backgroundColor: rgbCss(color),
        WebkitMaskImage: "url(/icons/markers.png)",
        maskImage: "url(/icons/markers.png)",
        WebkitMaskSize: "300% 100%",
        maskSize: "300% 100%",
        WebkitMaskPosition: pos,
        maskPosition: pos,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
      }}
    />
  );
}

// Legend rows: shape = what happened, colour = who was involved.
const MARKER_LEGEND: {
  c: EventCategory;
  icon: IconName;
  label: string;
  colors: RGB[];
  note?: string;
}[] = [
  { c: "loot", icon: "chest", label: "Loot", colors: [EVENT_COLOR.Loot] },
  {
    c: "kill",
    icon: "skull",
    label: "Kills",
    colors: [EVENT_COLOR.Kill, EVENT_COLOR.BotKill],
    note: "human · bot",
  },
  {
    c: "death",
    icon: "cross",
    label: "Deaths",
    colors: [EVENT_COLOR.Killed, EVENT_COLOR.BotKilled],
    note: "human · bot",
  },
  {
    c: "storm",
    icon: "cross",
    label: "Storm deaths",
    colors: [EVENT_COLOR.KilledByStorm],
  },
];

export interface Stats {
  players: number;
  humans: number;
  bots: number;
  kills: number;
  deaths: number;
  storm: number;
  loot: number;
  positions: number;
}

interface Props {
  index: IndexData;
  loading: boolean;
  selectedMap: string;
  onMap: (m: string) => void;
  dates: string[];
  selectedDate: string;
  onDate: (d: string) => void;
  matches: MatchSummary[];
  selectedMatch: string;
  onMatch: (m: string) => void;
  playerFilter: "all" | "humans" | "bots";
  onPlayerFilter: (p: "all" | "humans" | "bots") => void;
  showPaths: boolean;
  onShowPaths: (v: boolean) => void;
  showEvents: boolean;
  onShowEvents: (v: boolean) => void;
  enabledCategories: Set<EventCategory>;
  onToggleCategory: (c: EventCategory) => void;
  heatmapMode: HeatmapMode;
  onHeatmap: (m: HeatmapMode) => void;
  stats: Stats;
  onResetView: () => void;
}

const HEATMAPS: { id: HeatmapMode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "traffic", label: "Traffic" },
  { id: "kills", label: "Kills" },
  { id: "deaths", label: "Deaths" },
  { id: "loot", label: "Loot" },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-slate-800 px-4 py-3">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {title}
      </h3>
      {children}
    </div>
  );
}

const selectCls =
  "w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-200 focus:border-sky-500 focus:outline-none";

function prettyDate(d: string) {
  return d.replace("February_", "Feb ");
}

export default function Sidebar(p: Props) {
  return (
    <aside className="flex h-full w-72 shrink-0 flex-col overflow-y-auto bg-[#0d121c] text-slate-200">
      <Section title="Map">
        <select
          value={p.selectedMap}
          onChange={(e) => p.onMap(e.target.value)}
          className={selectCls}
        >
          {p.index.maps.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id}
            </option>
          ))}
        </select>
      </Section>

      <Section title="Day">
        <select
          value={p.selectedDate}
          onChange={(e) => p.onDate(e.target.value)}
          className={selectCls}
        >
          <option value="all">All days</option>
          {p.dates.map((d) => (
            <option key={d} value={d}>
              {prettyDate(d)}
            </option>
          ))}
        </select>
      </Section>

      <Section title={`Match (${p.matches.length})`}>
        <select
          value={p.selectedMatch}
          onChange={(e) => p.onMatch(e.target.value)}
          className={selectCls}
        >
          <option value="all">
            All matches{p.selectedDate !== "all" ? " this day" : ""}
          </option>
          {p.matches.map((m) => (
            <option key={m.id} value={m.id}>
              {prettyDate(m.date)} · {m.humans}H {m.bots}B · {m.id.slice(0, 8)}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-[11px] text-slate-500">
          {p.selectedMatch !== "all"
            ? "Single match — use the timeline below to watch it unfold."
            : p.selectedDate !== "all"
              ? "Showing every match on this day at once."
              : "Showing every match on this map."}
        </p>
      </Section>

      <Section title="Players">
        <div className="grid grid-cols-3 gap-1">
          {(["all", "humans", "bots"] as const).map((f) => (
            <button
              key={f}
              onClick={() => p.onPlayerFilter(f)}
              className={`rounded px-2 py-1.5 text-xs capitalize transition ${
                p.playerFilter === f
                  ? "bg-sky-500 text-white"
                  : "bg-slate-800 text-slate-400 hover:bg-slate-700"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-4 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-4 rounded"
              style={{ background: rgbCss([56, 189, 248]) }}
            />
            Human
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-4 rounded"
              style={{ background: rgbCss([148, 163, 184]) }}
            />
            Bot
          </span>
        </div>
      </Section>

      <Section title="Layers">
        <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={p.showPaths}
            onChange={(e) => p.onShowPaths(e.target.checked)}
            className="accent-sky-500"
          />
          Player paths
        </label>
        <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={p.showEvents}
            onChange={(e) => p.onShowEvents(e.target.checked)}
            className="accent-sky-500"
          />
          Event markers
        </label>
        {p.showEvents && (
          <div className="ml-6 mt-1 space-y-1.5">
            {MARKER_LEGEND.map((row) => (
              <label
                key={row.c}
                className="flex cursor-pointer items-center gap-2 text-xs"
              >
                <input
                  type="checkbox"
                  checked={p.enabledCategories.has(row.c)}
                  onChange={() => p.onToggleCategory(row.c)}
                  className="accent-sky-500"
                />
                <span className="flex items-center gap-0.5">
                  {row.colors.map((col, i) => (
                    <IconBadge key={i} icon={row.icon} color={col} />
                  ))}
                </span>
                <span>{row.label}</span>
                {row.note && (
                  <span className="text-[10px] text-slate-500">({row.note})</span>
                )}
              </label>
            ))}
          </div>
        )}
      </Section>

      <Section title="Heatmap">
        <div className="grid grid-cols-3 gap-1">
          {HEATMAPS.map((h) => (
            <button
              key={h.id}
              onClick={() => p.onHeatmap(h.id)}
              className={`rounded px-2 py-1.5 text-xs transition ${
                p.heatmapMode === h.id
                  ? "bg-sky-500 text-white"
                  : "bg-slate-800 text-slate-400 hover:bg-slate-700"
              }`}
            >
              {h.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="In view">
        {p.loading ? (
          <p className="text-xs text-slate-500">Loading map data…</p>
        ) : (
          <div className="grid grid-cols-2 gap-y-1 text-xs">
            <Stat label="Players" value={p.stats.players} />
            <Stat label="Humans" value={p.stats.humans} />
            <Stat label="Bots" value={p.stats.bots} />
            <Stat label="Loot" value={p.stats.loot} color="loot" />
            <Stat label="Kills" value={p.stats.kills} color="kill" />
            <Stat label="Deaths" value={p.stats.deaths} color="death" />
            <Stat label="Storm" value={p.stats.storm} color="storm" />
            <Stat label="Pos. pts" value={p.stats.positions} />
          </div>
        )}
      </Section>

      <div className="mt-auto px-4 py-3">
        <button
          onClick={p.onResetView}
          className="w-full rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 transition hover:bg-slate-700"
        >
          Reset view
        </button>
      </div>
    </aside>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color?: EventCategory;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {color && (
        <span
          className="inline-block h-2 w-2 rounded-full"
          style={{ background: rgbCss(CATEGORY_COLOR[color]) }}
        />
      )}
      <span className="text-slate-500">{label}</span>
      <span className="ml-auto mr-2 font-mono text-slate-200">
        {value.toLocaleString()}
      </span>
    </div>
  );
}
