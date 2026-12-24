import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { readJson } from "./read-json.js";

const source = z.object({
  name: z.string(),
  publisher: z.string(),
  dataset: z.url(),
  licence: z.string(),
});

const layer = z.looseObject({
  id: z.string(),
  name: z.string(),
  name_km: z.string(),
  kind: z.enum(["point", "line", "area"]),
  year: z.string(),
  about: z.string(),
  limit: z.string(),
  features: z.number(),
  source,
  also_uses: z.array(source).optional(),
});

const around = z.object({
  public_schools: z.number(),
  public_pupils: z.number(),
  primary_schools: z.number(),
  primary_pupils_per_class: z.number().nullable(),
  schools_in_2013_flood_area: z.number(),
  insured_health: z.number(),
  ev_charging: z.number(),
  bus_lines: z.array(z.string()),
});

const area = z.object({
  piped_water_2017_pct: z.number(),
  nearest_public_school_m: z.number(),
  nearest_insured_health_m: z.number(),
  radius: z.object({ "500": around, "1000": around, "2000": around }),
});

const overview = z.object({
  attribution: z.string(),
  city: z.object({
    primary_pupils_per_class: z.number(),
    public_schools: z.number(),
    public_pupils: z.number(),
  }),
  layers: z.array(layer).min(1),
});

/** Reads the Open Development Cambodia layers from data/odc/final. They never change a score. */
export async function loadOpenLayers(dataDir: string) {
  const file = (name: string) => path.join(dataDir, "odc", "final", name);
  const [info, areas] = await Promise.all([
    readJson(file("layers.json"), overview),
    readJson(file("areas.json"), z.record(z.string(), area)),
  ]);
  const shapes = await Promise.all(
    info.layers.map(async ({ id }): Promise<[string, string]> => [
      id,
      await readFile(file(`${id}.geojson`), "utf8"),
    ]),
  );
  return {
    ...info,
    areaByHex: new Map(Object.entries(areas)),
    geojson: new Map(shapes),
    sources: info.layers
      .flatMap((l) => [l.source, ...(l.also_uses ?? [])])
      .map(({ name, publisher, dataset, licence }) => ({ name, publisher, licence, url: dataset })),
  };
}
