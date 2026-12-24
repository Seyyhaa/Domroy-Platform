import { sangkatAt } from "../../data/geo.js";
import type { OpenData, RadiusKey } from "../../data/load.js";
import { distanceM, placesFrom, type Place } from "../../data/places.js";

export type AlertArea =
  { kind: "hex"; id: string; radius: RadiusKey } | { kind: "sangkat"; id: string };

/** What an alert remembers about a place, to recognise it in the next release. */
export type KnownPlace = { ids: string[]; name: string; lat: number; lon: number };

export type FoundPlace = Place & { distance_m: number };

export const areaKey = (area: AlertArea) =>
  area.kind === "hex" ? `hex:${area.id}:${area.radius}` : `sangkat:${area.id}`;

/** The point that distances are measured from, or undefined when the area is not in the data. */
export function centreOf(data: OpenData, area: AlertArea) {
  if (area.kind === "hex") return data.areaById.get(area.id);
  const sangkat = data.sangkatById.get(area.id);
  return sangkat && { lat: sangkat.label_lat, lon: sangkat.label_lon };
}

/** Places of one type in the area: around the hexagon's centre, or inside the Sangkat's border. */
export function placesIn(data: OpenData, type: string, area: AlertArea): FoundPlace[] {
  const centre = centreOf(data, area);
  if (!centre) return [];
  const places = placesFrom(data.places, type, centre.lat, centre.lon);
  if (area.kind === "hex") return places.filter((p) => p.distance_m <= Number(area.radius));
  const shape = data.sangkatShapes.filter((s) => s.sangkat_id === area.id);
  return places.filter((p) => sangkatAt(shape, p.lat, p.lon));
}

const nameKey = (name: string | null) =>
  (name ?? "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

export const remember = (data: OpenData, p: Place): KnownPlace => ({
  ids: data.places.sourceIds.get(p.id) ?? [p.id],
  name: nameKey(p.name),
  lat: p.lat,
  lon: p.lon,
});

/** A place with the same name this close is the same place under a new record. */
const SAME_PLACE_M = 150;

/**
 * Compares a new release with what the alert knows. `fresh` are places it has never seen.
 * `learned` also holds known places that got new records, so they stay recognised later.
 */
export function compare(data: OpenData, known: KnownPlace[], now: FoundPlace[]) {
  const ids = new Set(known.flatMap((k) => k.ids));
  const byName = new Map<string, KnownPlace[]>();
  for (const k of known) if (k.name) byName.set(k.name, [...(byName.get(k.name) ?? []), k]);

  const fresh: FoundPlace[] = [];
  const learned: KnownPlace[] = [];
  for (const place of now) {
    const seen = remember(data, place);
    if (seen.ids.every((id) => ids.has(id))) continue;
    learned.push(seen);
    const sameName = byName.get(seen.name) ?? [];
    const isKnown =
      seen.ids.some((id) => ids.has(id)) ||
      sameName.some((k) => distanceM(k.lat, k.lon, seen.lat, seen.lon) <= SAME_PLACE_M);
    if (!isKnown) fresh.push(place);
  }
  return { fresh, learned };
}
