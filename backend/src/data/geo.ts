import { latLngToCell } from "h3-js";
import type { SangkatShape } from "./load.js";

export const H3_RESOLUTION = 8;

export const hexAt = (lat: number, lon: number) => latLngToCell(lat, lon, H3_RESOLUTION);

function inRing(lon: number, lat: number, ring: [number, number][]) {
  let inside = false;
  let previous = ring.at(-1);
  for (const current of ring) {
    if (previous) {
      const [x1, y1] = current;
      const [x2, y2] = previous;
      if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) {
        inside = !inside;
      }
    }
    previous = current;
  }
  return inside;
}

/** The Sangkat that contains the point, or undefined outside Phnom Penh. */
export function sangkatAt(shapes: SangkatShape[], lat: number, lon: number): string | undefined {
  return shapes.find(({ polygons }) =>
    polygons.some(
      ([outer, ...holes]) =>
        outer !== undefined &&
        inRing(lon, lat, outer) &&
        !holes.some((hole) => inRing(lon, lat, hole)),
    ),
  )?.sangkat_id;
}
