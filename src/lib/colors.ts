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
