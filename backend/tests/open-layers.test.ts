import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { distanceM } from "../src/data/places.js";
import { openData } from "./helpers/data.js";

const api = request(createApp({ data: openData }));
const hex = "8865846999fffff";
const ids = ["public_schools", "insured_health", "bus_lines", "piped_water", "ev_charging"];

type Layer = { id: string; year: string; limit: string; features: number; source: object };
type Feature = {
  properties: { lat: number; lon: number; pupils: number; licence: string; source: string };
};

describe("GET /api/open-data", () => {
  it("lists every layer with its year, limit and source", async () => {
    const res = await api.get("/api/open-data");
    expect(res.status).toBe(200);
    expect(res.body.layers.map((l: Layer) => l.id)).toEqual(ids);
    for (const l of res.body.layers as Layer[]) {
      expect(l.year).toMatch(/20\d\d/);
      expect(l.limit).toBeTruthy();
      expect(l.source).toMatchObject({ licence: expect.stringMatching(/^CC-BY/) });
    }
  });
});

describe("GET /api/open-data/layers/:id", () => {
  it.each(ids)("sends %s with a source and licence on every feature", async (id) => {
    const res = await api.get(`/api/open-data/layers/${id}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("geo+json");
    const shapes = JSON.parse(res.text ?? String(res.body)) as { features: Feature[] };
    const listed = openData.openLayers.layers.find((l) => l.id === id);
    expect(shapes.features).toHaveLength(listed?.features ?? -1);
    for (const f of shapes.features) {
      expect(f.properties.source).toBeTruthy();
      expect(f.properties.licence).toMatch(/^CC-BY/);
    }
  });

  it("refuses an unknown layer", async () => {
    expect((await api.get("/api/open-data/layers/unicorns")).status).toBe(404);
  });
});

describe("GET /api/open-data/areas/:hexId", () => {
  it("counts the same schools and pupils as the layer", async () => {
    const shapes = JSON.parse(openData.openLayers.geojson.get("public_schools") ?? "") as {
      features: Feature[];
    };
    for (const area of openData.businessAreas.filter((_, i) => i % 40 === 0)) {
      const res = await api.get(`/api/open-data/areas/${area.cell}?radius=2000`);
      const near = shapes.features.filter(
        ({ properties: p }) => distanceM(area.lat, area.lon, p.lat, p.lon) <= 2000,
      );
      expect(res.body.public_schools).toBe(near.length);
      expect(res.body.public_pupils).toBe(near.reduce((sum, f) => sum + f.properties.pupils, 0));
    }
  });

  it("has a record for every hexagon", () => {
    expect([...openData.openLayers.areaByHex.keys()].sort()).toEqual(
      [...openData.hexById.keys()].sort(),
    );
  });

  it("refuses a bad request", async () => {
    expect((await api.get(`/api/open-data/areas/${hex}?radius=700`)).status).toBe(400);
    expect((await api.get("/api/open-data/areas/nope")).status).toBe(400);
    expect((await api.get("/api/open-data/areas/88658469a0fffff")).status).toBe(404);
  });
});

describe("GET /api/sources", () => {
  it("names the Open Development Cambodia datasets", async () => {
    const res = await api.get("/api/sources");
    const names = res.body.sources.map((s: { name: string }) => s.name);
    for (const s of openData.openLayers.sources) expect(names).toContain(s.name);
  });
});
