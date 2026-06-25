// Shared types for the LILA BLACK player-journey tool.

export interface MapConfig {
  scale: number;
  originX: number;
  originZ: number;
  image: string;
  imgW: number;
  imgH: number;
}

/** [t, x, z] — t is match-normalised time (0..1), x/z are world coords. */
export type PathPoint = [number, number, number];

export interface PlayerEvent {
  type: EventType;
  t: number; // match-normalised time 0..1
  x: number;
  z: number;
}

export interface Player {
  id: string;
  bot: boolean;
  path: PathPoint[];
  events: PlayerEvent[];
}

export interface MatchData {
  date: string;
  /** Real recorded telemetry duration of the match, in milliseconds. */
  dur?: number;
  players: Player[];
}

export interface MapData {
  map: string;
  config: MapConfig;
  matches: Record<string, MatchData>;
}

export interface MatchSummary {
  id: string;
  map: string;
  date: string;
  humans: number;
  bots: number;
  players: number;
  events: Partial<Record<EventType, number>>;
}

export interface IndexData {
  maps: { id: string; config: MapConfig }[];
  dates: string[];
  matches: MatchSummary[];
  stats: { files: number; matches: number; maps: number };
}

export type EventType =
  | "Kill"
  | "Killed"
  | "BotKill"
  | "BotKilled"
  | "KilledByStorm"
  | "Loot";

export type EventCategory = "kill" | "death" | "storm" | "loot";

export type HeatmapMode = "off" | "traffic" | "kills" | "deaths" | "loot";
