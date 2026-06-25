// Client-side parser for uploaded .nakama-0 parquet files. Mirrors
// pipeline/process.py so an uploaded file behaves exactly like baked data —
// everything runs locally in the browser, nothing is sent anywhere.

import type {
  MatchData,
  MatchSummary,
  Player,
  EventType,
  PathPoint,
  PlayerEvent,
} from "./types";

export const CUSTOM_DATE = "Custom";
export const MAX_FILE_MB = 25;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
const POSITION_EVENTS = new Set(["Position", "BotPosition"]);
const REQUIRED_COLUMNS = [
  "user_id",
  "match_id",
  "map_id",
  "x",
  "z",
  "ts",
  "event",
];

export interface ParsedUpload {
  byMap: Record<string, Record<string, MatchData>>;
  summaries: MatchSummary[];
  maps: string[];
  rows: number;
  files: number;
}

function isBot(userId: string): boolean {
  return !String(userId).includes("-");
}

function eventStr(v: unknown): string {
  if (v instanceof Uint8Array) return new TextDecoder().decode(v);
  return String(v);
}

function tsMs(v: unknown): number {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "bigint") return Number(v);
  return Number(v);
}

interface RawRow {
  user_id: string;
  match_id: string;
  map_id: string;
  x: number;
  z: number;
  ts: unknown;
  event: unknown;
}

async function readRows(file: File): Promise<RawRow[]> {
  // Accept any parquet (extension is irrelevant — .nakama-0, .nakama-1, etc.);
  // we validate by actually parsing it and checking the schema.
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(
      `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB, over the ${MAX_FILE_MB} MB limit.`,
    );
  }

  let rows: RawRow[];
  try {
    const { parquetReadObjects } = await import("hyparquet");
    const buf = await file.arrayBuffer();
    const asyncBuffer = {
      byteLength: buf.byteLength,
      slice: (start: number, end?: number) => buf.slice(start, end),
    };
    rows = (await parquetReadObjects({ file: asyncBuffer })) as RawRow[];
  } catch {
    throw new Error(
      `"${file.name}" could not be read — it doesn't look like a valid parquet file.`,
    );
  }

  if (!rows.length) {
    throw new Error(`"${file.name}" is empty.`);
  }
  const cols = new Set(Object.keys(rows[0]));
  const missing = REQUIRED_COLUMNS.filter((c) => !cols.has(c));
  if (missing.length) {
    throw new Error(
      `"${file.name}" isn't in the correct format (missing column${
        missing.length > 1 ? "s" : ""
      }: ${missing.join(", ")}).`,
    );
  }
  return rows;
}

export async function parseUploadedFiles(
  files: File[],
  knownMaps: Set<string>,
): Promise<ParsedUpload> {
  // map -> match -> user -> accumulating player
  const acc: Record<
    string,
    Record<
      string,
      {
        tmin: number;
        tmax: number;
        players: Record<
          string,
          { bot: boolean; raw: { ms: number; x: number; z: number; ev: string }[] }
        >;
      }
    >
  > = {};
  const unknown = new Set<string>();
  let rowCount = 0;

  for (const file of files) {
    const rows = await readRows(file);
    for (const r of rows) {
      const mapId = String(r.map_id);
      if (!knownMaps.has(mapId)) {
        unknown.add(mapId);
        continue;
      }
      rowCount++;
      const matchId = String(r.match_id);
      const userId = String(r.user_id);
      const ms = tsMs(r.ts);
      const ev = eventStr(r.event);

      const m = (acc[mapId] ??= {});
      const match = (m[matchId] ??= { tmin: ms, tmax: ms, players: {} });
      match.tmin = Math.min(match.tmin, ms);
      match.tmax = Math.max(match.tmax, ms);
      const pl = (match.players[userId] ??= { bot: isBot(userId), raw: [] });
      pl.raw.push({ ms, x: Number(r.x), z: Number(r.z), ev });
    }
  }

  if (unknown.size) {
    throw new Error(
      `Unknown map(s): ${[...unknown].join(", ")}. Expected one of ${[
        ...knownMaps,
      ].join(", ")}.`,
    );
  }

  const byMap: Record<string, Record<string, MatchData>> = {};
  const summaries: MatchSummary[] = [];

  for (const [mapId, matches] of Object.entries(acc)) {
    byMap[mapId] = {};
    for (const [matchId, match] of Object.entries(matches)) {
      const span = match.tmax - match.tmin || 1;
      const players: Player[] = [];
      let humans = 0;
      let bots = 0;
      const counts: Partial<Record<EventType, number>> = {};

      for (const [id, p] of Object.entries(match.players)) {
        p.bot ? bots++ : humans++;
        const path: PathPoint[] = [];
        const events: PlayerEvent[] = [];
        for (const row of p.raw) {
          const t = Math.round(((row.ms - match.tmin) / span) * 1e4) / 1e4;
          if (POSITION_EVENTS.has(row.ev)) {
            path.push([t, row.x, row.z]);
          } else {
            const type = row.ev as EventType;
            counts[type] = (counts[type] ?? 0) + 1;
            events.push({ type, t, x: row.x, z: row.z });
          }
        }
        path.sort((a, b) => a[0] - b[0]);
        players.push({ id, bot: p.bot, path, events });
      }

      byMap[mapId][matchId] = {
        date: CUSTOM_DATE,
        dur: match.tmax - match.tmin,
        players,
      };
      summaries.push({
        id: matchId,
        map: mapId,
        date: CUSTOM_DATE,
        humans,
        bots,
        players: humans + bots,
        events: counts,
      });
    }
  }

  return {
    byMap,
    summaries,
    maps: Object.keys(byMap),
    rows: rowCount,
    files: files.length,
  };
}
