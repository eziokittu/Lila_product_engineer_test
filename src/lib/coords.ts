import type { MapConfig } from "./types";

/**
 * World -> minimap pixel transform (straight from the dataset README).
 *
 *   u = (x - originX) / scale          // 0..1 across the map
 *   v = (z - originZ) / scale
 *   px = u * imgW
 *   py = (1 - v) * imgH                 // Y flipped: image origin is top-left
 *
 * We render in deck.gl's OrthographicView in this pixel space, so the returned
 * [px, py] are used directly as positions (py grows downward, matching the
 * flipped image axis).
 */
export function worldToPixel(
  x: number,
  z: number,
  c: MapConfig,
): [number, number] {
  const u = (x - c.originX) / c.scale;
  const v = (z - c.originZ) / c.scale;
  return [u * c.imgW, (1 - v) * c.imgH];
}
