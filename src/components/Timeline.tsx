"use client";

interface Props {
  time: number;
  playing: boolean;
  speed: number;
  /** Real recorded match duration (ms). When set, the clock shows game time. */
  durationMs: number | null;
  onScrub: (t: number) => void;
  onTogglePlay: () => void;
  onSpeed: (s: number) => void;
  disabled: boolean;
}

const SPEEDS = [0.5, 1, 2, 4];

/** Format milliseconds as a m:ss.mmm game clock. */
function clock(ms: number): string {
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

export default function Timeline({
  time,
  playing,
  speed,
  durationMs,
  onScrub,
  onTogglePlay,
  onSpeed,
  disabled,
}: Props) {
  const label =
    durationMs != null
      ? `${clock(time * durationMs)} / ${clock(durationMs)}`
      : `${(time * 100).toFixed(0)}%`;
  return (
    <div className="flex items-center gap-3 border-t border-slate-800 bg-[#0d121c] px-4 py-3">
      <button
        onClick={onTogglePlay}
        disabled={disabled}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700"
        title={playing ? "Pause" : "Play"}
      >
        {playing ? (
          <span className="text-sm">❚❚</span>
        ) : (
          <span className="ml-0.5 text-sm">▶</span>
        )}
      </button>

      <span
        className="shrink-0 whitespace-nowrap font-mono text-xs text-slate-400"
        title={
          durationMs != null
            ? "Recorded telemetry time (the dataset's timestamps span <1s per match)"
            : "Match-normalised progress"
        }
      >
        {label}
      </span>

      <input
        type="range"
        min={0}
        max={1000}
        value={Math.round(time * 1000)}
        disabled={disabled}
        onChange={(e) => onScrub(Number(e.target.value) / 1000)}
        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500 disabled:opacity-40"
      />

      <div className="flex shrink-0 items-center gap-1">
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => onSpeed(s)}
            disabled={disabled}
            className={`rounded px-2 py-1 text-xs transition ${
              speed === s
                ? "bg-sky-500 text-white"
                : "bg-slate-800 text-slate-400 hover:bg-slate-700"
            } disabled:opacity-40`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
