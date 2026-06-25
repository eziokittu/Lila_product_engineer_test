import type { EventType, EventCategory } from "./types";

export type RGB = [number, number, number];

// Path colours — humans pop, bots recede.
export const HUMAN_PATH: RGB = [56, 189, 248]; // sky-400
export const BOT_PATH: RGB = [148, 163, 184]; // slate-400

// Event category colours.
export const CATEGORY_COLOR: Record<EventCategory, RGB> = {
  kill: [255, 159, 28], // orange — a kill the player got
  death: [239, 68, 68], // red — the player was killed
  storm: [168, 85, 247], // purple — died to the storm
  loot: [250, 204, 21], // gold — picked up an item
};

export const CATEGORY_LABEL: Record<EventCategory, string> = {
  kill: "Kills",
  death: "Deaths",
  storm: "Storm deaths",
  loot: "Loot",
};

// --- Per-event-type marker styling -----------------------------------------
// Colour encodes WHO was involved; icon shape encodes WHAT happened.
export type IconName = "chest" | "skull" | "cross";

const RED: RGB = [239, 68, 68]; // involves a human
const ORANGE: RGB = [249, 115, 22]; // involves a bot
const YELLOW: RGB = [250, 204, 21]; // loot
const PURPLE: RGB = [168, 85, 247]; // storm

export const EVENT_COLOR: Record<EventType, RGB> = {
  Loot: YELLOW,
  Kill: RED, // human killed a human
  BotKill: ORANGE, // human killed a bot
  Killed: RED, // human killed by a human
  BotKilled: ORANGE, // human killed by a bot
  KilledByStorm: PURPLE,
};

export const EVENT_ICON: Record<EventType, IconName> = {
  Loot: "chest",
  Kill: "skull",
  BotKill: "skull",
  Killed: "cross",
  BotKilled: "cross",
  KilledByStorm: "cross",
};

// Atlas cell index (markers.png is 3 cells wide, left→right).
export const ICON_INDEX: Record<IconName, number> = {
  chest: 0,
  skull: 1,
  cross: 2,
};

export function eventCategory(type: EventType): EventCategory {
  switch (type) {
    case "Kill":
    case "BotKill":
      return "kill";
    case "Killed":
    case "BotKilled":
      return "death";
    case "KilledByStorm":
      return "storm";
    case "Loot":
      return "loot";
  }
}

export function rgbCss(c: RGB, a = 1): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

/** A darker shade of a colour — used for marker outlines. */
export function darken(c: RGB, f = 0.45): RGB {
  return [Math.round(c[0] * f), Math.round(c[1] * f), Math.round(c[2] * f)];
}
