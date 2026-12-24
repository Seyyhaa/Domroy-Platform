import { hexAt } from "../../data/geo.js";
import type { Area, Hex, OpenData, RadiusKey } from "../../data/load.js";

export type Vertical = "clinic" | "school";
export const verticals = ["clinic", "school"] as const;

/** Only the columns one map layer needs. */
export function hexLayer(hexes: Hex[], vertical: Vertical) {
  return hexes.map((h) => ({
    hex_id: h.hex_id,
    sangkat_id: h.sangkat_id,
    population: h.population,
    [`nearest_${vertical}_km`]: h[`nearest_${vertical}_km`],
    [`${vertical}_count_1km`]: h[`${vertical}_count_1km`],
    [`newly_reached_${vertical}`]: h[`newly_reached_${vertical}`],
    [`gap_score_${vertical}`]: h[`gap_score_${vertical}`],
    land_price_band: h.land_price_band,
  }));
}

const metrics = (area: Area, vertical: Vertical, radius: RadiusKey) => {
  const service = vertical === "clinic" ? area.health : area.education;
  const { score, people_within, newly_reached, competitors } = service.radius[radius];
  return {
    gap_score: score,
    people_within,
    newly_reached,
    facility_count: competitors,
    nearest: service.nearest,
  };
};

/**
 * Looks up the frozen record of a hexagon. The figures are measured from its centre,
 * so they always match the Top 5 and the slides.
 */
export function analyzeHex(data: OpenData, hexId: string, radius: RadiusKey) {
  const area = data.areaById.get(hexId);
  const hex = data.hexById.get(hexId);
  if (!area || !hex) return undefined;
  return {
    hex_id: hexId,
    centre: { lat: area.lat, lon: area.lon },
    measured_from: "hex_centre",
    radius_m: Number(radius),
    sangkat_id: hex.sangkat_id,
    sangkat: area.sangkat,
    sangkat_km: data.sangkatById.get(hex.sangkat_id)?.name_km ?? null,
    khan: area.khan,
    population: hex.population,
    land_price_band: hex.land_price_band,
    clinic: metrics(area, "clinic", radius),
    school: metrics(area, "school", radius),
  };
}

export const analyzePoint = (data: OpenData, lat: number, lon: number, radius: RadiusKey) =>
  analyzeHex(data, hexAt(lat, lon), radius);
