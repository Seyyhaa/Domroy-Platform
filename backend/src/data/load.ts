import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const byRadius = <T extends z.ZodType>(value: T) =>
  z.object({ "500": value, "1000": value, "2000": value });

const meta = z.looseObject({ frozen_at: z.string() });

const hex = z.object({
  hex_id: z.string(),
  sangkat_id: z.string(),
  population: z.number(),
  nearest_clinic_km: z.number(),
  clinic_count_1km: z.number(),
  newly_reached_clinic: z.number(),
  gap_score_clinic: z.number(),
  nearest_school_km: z.number(),
  school_count_1km: z.number(),
  newly_reached_school: z.number(),
  gap_score_school: z.number(),
  land_price_band: z.enum(["low", "mid", "high", "no data"]),
});

const sangkat = z.object({
  sangkat_id: z.string(),
  name: z.string(),
  name_km: z.string(),
  khan: z.string(),
  label_lat: z.number(),
  label_lon: z.number(),
});

const site = z.looseObject({
  rank: z.number(),
  hex_id: z.string(),
  lat: z.number(),
  lon: z.number(),
  sangkat: z.string(),
  khan: z.string(),
  newly_reached: z.number(),
  status: z.enum(["strong", "sensitive", "unconfirmed"]),
  explanation_en: z.array(z.string()),
  explanation_km: z.array(z.string()),
});

const nearest = z.object({
  id: z.string(),
  name: z.string().nullable(),
  type: z.string().optional(),
  lat: z.number(),
  lon: z.number(),
  distance_m: z.number(),
});

const service = z.object({
  radius: byRadius(
    z.object({
      score: z.number(),
      people_within: z.number(),
      newly_reached: z.number(),
      competitors: z.number(),
    }),
  ),
  nearest: z.array(nearest),
});

const area = z.object({
  cell: z.string(),
  lat: z.number(),
  lon: z.number(),
  sangkat: z.string(),
  khan: z.string(),
  health: service,
  education: service,
});

const business = z.object({
  radius: byRadius(
    z.object({
      people_within: z.number(),
      competitors: z.number(),
      residents_per_shop: z.number().nullable(),
      room_score: z.number().nullable(),
      room_steady: z.boolean().nullable(),
      demand_score: z.number().nullable(),
    }),
  ),
  nearest: z.array(nearest),
});

const businessArea = z.object({
  cell: z.string(),
  lat: z.number(),
  lon: z.number(),
  sangkat: z.string(),
  khan: z.string(),
  coffee_shop: business,
  restaurant: business,
  pharmacy: business,
});

const ring = z.array(z.tuple([z.number(), z.number()]));
const shapes = z.object({
  features: z.array(
    z.object({
      properties: z.object({ sangkat_id: z.string() }),
      geometry: z.discriminatedUnion("type", [
        z.object({ type: z.literal("Polygon"), coordinates: z.array(ring) }),
        z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(ring)) }),
      ]),
    }),
  ),
});

export type RadiusKey = "500" | "1000" | "2000";
export type Hex = z.infer<typeof hex>;
export type Area = z.infer<typeof area>;
export type BusinessArea = z.infer<typeof businessArea>;
export type Sangkat = z.infer<typeof sangkat>;
export type SangkatShape = { sangkat_id: string; polygons: [number, number][][][] };
export type OpenData = Awaited<ReturnType<typeof loadOpenData>>;

async function read<T extends z.ZodType>(file: string, schema: T): Promise<z.infer<T>> {
  const result = schema.safeParse(JSON.parse(await readFile(file, "utf8")));
  if (result.success) return result.data;
  const first = result.error.issues[0];
  throw new Error(`${file} has an unexpected shape at ${first?.path.join(".")}: ${first?.message}`);
}

/** Reads the frozen open data once at startup. Nothing here is calculated or changed. */
export async function loadOpenData(dataDir: string) {
  const clean = (name: string) => path.join(dataDir, "clean", name);
  const final = (name: string) => path.join(dataDir, "domroy-data", "final", name);

  const [hexes, top5, sangkats, geo, areas, businessAreas, hexesGeojson] = await Promise.all([
    read(clean("hexes.json"), z.object({ meta, hexes: z.array(hex).min(1) })),
    read(
      clean("top5.json"),
      z.object({
        meta: meta.extend({ khmer_approved_by: z.string().nullable() }),
        clinic: z.array(site).length(5),
        school: z.array(site).length(5),
      }),
    ),
    read(clean("sangkats.json"), z.object({ sangkats: z.array(sangkat).min(1) })),
    read(clean("sangkats.geojson"), shapes),
    read(final("areas.json"), z.array(area).min(1)),
    read(final("business_areas.json"), z.array(businessArea).min(1)),
    readFile(clean("hexes.geojson"), "utf8"),
  ]);

  return {
    meta: hexes.meta,
    hexes: hexes.hexes,
    hexById: new Map(hexes.hexes.map((h) => [h.hex_id, h])),
    hexesGeojson,
    top5,
    sangkats: sangkats.sangkats,
    sangkatById: new Map(sangkats.sangkats.map((s) => [s.sangkat_id, s])),
    sangkatShapes: geo.features.map(({ properties, geometry }): SangkatShape => ({
      sangkat_id: properties.sangkat_id,
      polygons: geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates,
    })),
    areaById: new Map(areas.map((a) => [a.cell, a])),
    businessAreas,
    businessById: new Map(businessAreas.map((b) => [b.cell, b])),
  };
}
