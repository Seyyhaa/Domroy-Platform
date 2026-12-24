import type { BusinessArea, OpenData, RadiusKey } from "../../data/load.js";
import { placesFrom } from "../../data/places.js";

/** These three keep the results of the frozen release. All other types come from data/places. */
const frozenTypes = ["coffee_shop", "restaurant", "pharmacy"] as const;
type FrozenType = (typeof frozenTypes)[number];
const isFrozen = (type: string): type is FrozenType => frozenTypes.some((t) => t === type);

/** Clinics and schools are scored by the service-gap engine, so they are not a choice here. */
const serviceTypes = ["health_facility", "school", "kindergarten"];

const LISTED = 8;

export const businessTypes = (data: OpenData) =>
  data.places.types.filter((t) => !serviceTypes.includes(t.id));

function figures(data: OpenData, area: BusinessArea, type: string, radius: RadiusKey) {
  if (isFrozen(type)) return area[type].radius[radius];
  const { areas, cellIndex } = data.places;
  const i = cellIndex.get(area.cell);
  const row = areas.types[type]?.[radius];
  const people = i === undefined ? undefined : areas.people_within[radius][i];
  const competitors = i === undefined ? undefined : row?.competitors[i];
  if (i === undefined || !row || people === undefined || competitors === undefined) {
    throw new Error(`place_areas.json has no ${type} figures for ${area.cell}`);
  }
  return {
    people_within: people,
    competitors,
    residents_per_shop: row.residents_per_shop?.[i] ?? null,
    room_score: row.room_score?.[i] ?? null,
    room_steady: row.room_steady?.[i] ?? null,
    demand_score: areas.demand_score[radius][i] ?? null,
  };
}

export const summary = (data: OpenData, area: BusinessArea, type: string, radius: RadiusKey) => ({
  hex_id: area.cell,
  centre: { lat: area.lat, lon: area.lon },
  sangkat: area.sangkat,
  khan: area.khan,
  ...figures(data, area, type, radius),
});

/** The nearest places. For the frozen types, the same ones the score was counted from. */
export function nearest(data: OpenData, area: BusinessArea, type: string) {
  if (isFrozen(type)) return area[type].nearest;
  return placesFrom(data.places, type, area.lat, area.lon)
    .slice(0, LISTED)
    .map(({ id, name, lat, lon, distance_m }) => ({ id, name, lat, lon, distance_m }));
}

/** How many places of every type are within the radius of a point, by group. */
export function countsAround(data: OpenData, lat: number, lon: number, radius: number) {
  const { groups, types } = data.places;
  return groups.map((group) => ({
    ...group,
    types: types
      .filter((t) => t.group === group.id)
      .map(({ id, name, name_km }) => {
        const near = placesFrom(data.places, id, lat, lon);
        return {
          id,
          name,
          name_km,
          count: near.filter((p) => p.distance_m <= radius).length,
          nearest_m: near[0]?.distance_m ?? null,
        };
      }),
  }));
}
