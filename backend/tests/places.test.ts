import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { distanceM } from "../src/data/places.js";
import { frozen, openData } from "./helpers/data.js";

const api = request(createApp({ data: openData }));
const centralMarket = "lat=11.5696&lon=104.921";
const hex = "8865846999fffff";

type Type = { id: string; group: string; name_km: string; places: number; has_score: boolean };
type Near = { count: number; id: string };

describe("GET /api/place-types", () => {
  it("offers many types in groups, each with places behind it", async () => {
    const res = await api.get("/api/place-types");
    const types: Type[] = res.body.place_types;
    const groups = res.body.groups.map((g: { id: string }) => g.id);
    expect(types.length).toBeGreaterThan(50);
    expect(new Set(types.map((t) => t.id)).size).toBe(types.length);
    for (const t of types) {
      expect(groups).toContain(t.group);
      expect(t.name_km).toMatch(/[\u1780-\u17d3]/);
      expect(t.places).toBeGreaterThan(0);
    }
  });

  it("leaves clinics and schools to the service-gap engine", async () => {
    const res = await api.get("/api/place-types");
    const ids = res.body.place_types.map((t: Type) => t.id);
    expect(ids).not.toContain("health_facility");
    expect(ids).not.toContain("school");
  });
});

describe("suitability of the new types", () => {
  const scored = openData.places.types.filter((t) => t.has_score).map((t) => t.id);
  const counted = openData.places.types.filter((t) => !t.has_score && t.id !== "pharmacy");

  it.each(scored)("ranks areas for %s", async (type) => {
    const res = await api.get(`/api/suitability?type=${type}`);
    expect(res.status).toBe(200);
    expect(res.body.areas).toHaveLength(5);
    expect(res.body.areas[0].room_score).toBeGreaterThan(90);
  });

  it("follows the published formula", async () => {
    const res = await api.get("/api/suitability?type=bakery&limit=1000");
    expect(res.body.areas.length).toBeGreaterThan(600);
    for (const a of res.body.areas) {
      const expected = a.people_within / (a.competitors + 1);
      expect(Math.abs(a.residents_per_shop - expected)).toBeLessThanOrEqual(1);
    }
  });

  it("gives counts but no score where the data is too thin", async () => {
    const type = counted.find((t) => t.id === "fuel_station");
    expect(type?.note).toBeTruthy();
    expect((await api.get("/api/suitability?type=fuel_station")).status).toBe(400);
    const res = await api.get(`/api/suitability/${hex}?type=fuel_station`);
    expect(res.body.room_score).toBeNull();
    expect(res.body.competitors).toBeGreaterThanOrEqual(0);
    expect(res.body.nearest).toHaveLength(8);
  });

  it("keeps the frozen coffee shop results", async () => {
    const areas = frozen("domroy-data/final/business_areas.json") as {
      cell: string;
      coffee_shop: { radius: Record<string, object>; nearest: object[] };
    }[];
    const area = areas.find((a) => a.cell === hex);
    const res = await api.get(`/api/suitability/${hex}?type=coffee_shop`);
    expect(res.body).toMatchObject(area?.coffee_shop.radius["1000"] ?? { missing: true });
    expect(res.body.nearest).toEqual(area?.coffee_shop.nearest);
  });
});

describe("GET /api/places", () => {
  it("returns places inside the radius, nearest first, with source and licence", async () => {
    const res = await api.get(`/api/places?type=jewelry_store&${centralMarket}&radius=500`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThan(0);
    const distances = res.body.places.map((p: { distance_m: number }) => p.distance_m);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(Math.max(...distances)).toBeLessThanOrEqual(500);
    for (const p of res.body.places) {
      expect(p.sources.length).toBeGreaterThan(0);
      expect(p.licences.length).toBeGreaterThan(0);
    }
  });

  it("says how many there are when the list is cut", async () => {
    const res = await api.get(`/api/places?type=restaurant&${centralMarket}&limit=10`);
    expect(res.body.places).toHaveLength(10);
    expect(res.body.total).toBeGreaterThan(10);
  });

  it.each(["", `?type=unicorn&${centralMarket}`, "?type=bank&lat=11.5&lon=104.9&radius=700"])(
    "refuses a bad request %s",
    async (query) => {
      expect((await api.get(`/api/places${query}`)).status).toBe(400);
    },
  );

  it("says so when there is no data", async () => {
    const res = await api.get("/api/places?type=bank&lat=13.36&lon=103.86");
    expect(res.status).toBe(404);
  });
});

describe("GET /api/nearby", () => {
  it("counts every type, and agrees with the list of places", async () => {
    const res = await api.get(`/api/nearby?${centralMarket}`);
    const types: Near[] = res.body.groups.flatMap((g: { types: Near[] }) => g.types);
    expect(types).toHaveLength(openData.places.types.length);
    const list = await api.get(`/api/places?type=bank&${centralMarket}`);
    expect(types.find((t) => t.id === "bank")?.count).toBe(list.body.total);
  });

  it("refuses a request without a point", async () => {
    expect((await api.get("/api/nearby")).status).toBe(400);
  });
});

describe("GET /api/sources", () => {
  it("names a licence and a link for every source", async () => {
    const res = await api.get("/api/sources");
    expect(res.body.attribution).toContain("OpenStreetMap");
    for (const s of res.body.sources) {
      expect(s.licence).toBeTruthy();
      expect(s.url).toMatch(/^(https|s3):\/\//);
    }
  });
});

describe("distanceM", () => {
  it("gives the same distances as the frozen release", () => {
    for (const area of openData.businessAreas) {
      for (const p of area.coffee_shop.nearest) {
        const gap = Math.abs(distanceM(area.lat, area.lon, p.lat, p.lon) - p.distance_m);
        expect(gap).toBeLessThanOrEqual(1 + p.distance_m * 0.001);
      }
    }
  });
});
