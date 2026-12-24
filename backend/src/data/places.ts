import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { readJson } from "./read-json.js";

const group = z.object({ id: z.string(), name: z.string(), name_km: z.string() });

const placeType = z.object({
  id: z.string(),
  name: z.string(),
  name_km: z.string(),
  group: z.string(),
  places: z.number(),
  has_score: z.boolean(),
  note: z.string().optional(),
});

const counts = z.array(z.number());
const scores = z.array(z.number().nullable());
const byRadius = <T extends z.ZodType>(value: T) =>
  z.object({ "500": value, "1000": value, "2000": value });

// One list per figure, all in the order of `cells`.
const areaCounts = z.object({
  cells: z.array(z.string()).min(1),
  people_within: byRadius(counts),
  demand_score: byRadius(scores),
  types: z.record(
    z.string(),
    byRadius(
      z.object({
        competitors: counts,
        residents_per_shop: scores.optional(),
        room_score: scores.optional(),
        room_steady: z.array(z.boolean().nullable()).optional(),
      }),
    ),
  ),
});

const source = z.looseObject({ name: z.string(), url: z.string(), licence: z.string() });

/** Splits "a;b". Equal texts share one array, because thousands of places have the same source. */
const lists = new Map<string, string[]>();
function list(text: string) {
  const known = lists.get(text) ?? text.split(";");
  lists.set(text, known);
  return known;
}

const optional = z.string().transform((text) => text || null);
const place = z
  .object({
    id: z.string(),
    type: z.string(),
    name: optional,
    name_en: optional,
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    location: z.enum(["mapped", "official list", "listed"]),
    confidence: optional.transform((text) => (text === null ? null : Number(text))),
    opening_hours: optional,
    sources: z.string().min(1),
    licences: z.string().min(1),
  })
  .transform((row) => ({ ...row, sources: list(row.sources), licences: list(row.licences) }));

export type Place = z.infer<typeof place>;
export type PlaceType = z.infer<typeof placeType>;
export type PlaceData = Awaited<ReturnType<typeof loadPlaces>>;

/** Reads the places and their counts per hexagon from data/places/final. */
export async function loadPlaces(dataDir: string) {
  const file = (name: string) => path.join(dataDir, "places", "final", name);
  const [types, areas, sources, csv] = await Promise.all([
    readJson(
      file("place_types.json"),
      z.object({ groups: z.array(group).min(1), place_types: z.array(placeType).min(1) }),
    ),
    readJson(file("place_areas.json"), areaCounts),
    readJson(file("sources.json"), z.array(source).min(1)),
    readFile(file("places.csv"), "utf8"),
  ]);

  const byType = new Map(types.place_types.map((t): [string, Place[]] => [t.id, []]));
  // One row at a time, so the whole file never sits in memory twice. The free server is small.
  const sourceIds = new Map<string, string[]>();
  parse(csv, {
    columns: true,
    on_record: (record: unknown) => {
      const row = place.parse(record);
      const places = byType.get(row.type);
      if (!places) throw new Error(`places.csv has the unknown type ${row.type}`);
      places.push(row);
      sourceIds.set(
        row.id,
        z.object({ source_ids: z.string() }).parse(record).source_ids.split(";"),
      );
      return null;
    },
  });

  return {
    groups: types.groups,
    types: types.place_types,
    typeById: new Map(types.place_types.map((t) => [t.id, t])),
    byType,
    /** The records each place was made from. They change less between releases than place ids. */
    sourceIds,
    /** Changes whenever places.csv changes. */
    release: createHash("sha256").update(csv).digest("hex").slice(0, 16),
    areas,
    cellIndex: new Map(areas.cells.map((cell, i) => [cell, i])),
    sources,
  };
}

// Length of one degree on the WGS84 ellipsoid. A round Earth would be off by half a percent here.
const metresPerDegree = (lat: number) => {
  const angle = (lat * Math.PI) / 180;
  return {
    lat: 111_132.95 - 559.85 * Math.cos(2 * angle) + 1.18 * Math.cos(4 * angle),
    lon: 111_412.88 * Math.cos(angle) - 93.5 * Math.cos(3 * angle) + 0.12 * Math.cos(5 * angle),
  };
};

/** Straight-line metres between two points in or near the city. */
export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const degree = metresPerDegree((lat1 + lat2) / 2);
  return Math.hypot((lat2 - lat1) * degree.lat, (lon2 - lon1) * degree.lon);
}

/** Places of one type with their distance from a point, nearest first. */
export function placesFrom(data: PlaceData, type: string, lat: number, lon: number) {
  return (data.byType.get(type) ?? [])
    .map((p) => ({ ...p, distance_m: Math.round(distanceM(lat, lon, p.lat, p.lon)) }))
    .sort((a, b) => a.distance_m - b.distance_m || a.id.localeCompare(b.id));
}
