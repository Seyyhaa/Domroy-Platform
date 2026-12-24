import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { sangkatAt } from "../src/data/geo.js";
import { frozen, openData } from "./helpers/data.js";

const api = request(createApp({ data: openData }));
const firstClinicSite = { lat: 11.6491, lon: 104.896271, hex: "8865846999fffff" };

describe("GET /api/hexes", () => {
  it("returns all 804 hexes with the data date and sources", async () => {
    const res = await api.get("/api/hexes");
    expect(res.status).toBe(200);
    expect(res.body).toEqual(frozen("clean/hexes.json"));
    expect(res.body.hexes).toHaveLength(804);
  });

  it("keeps clinics and schools separate", async () => {
    const res = await api.get("/api/hexes?vertical=school");
    expect(res.body.hexes[0]).toHaveProperty("gap_score_school");
    expect(res.body.hexes[0]).not.toHaveProperty("gap_score_clinic");
  });

  it("refuses an unknown vertical", async () => {
    const res = await api.get("/api/hexes?vertical=bank");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_input");
  });

  it("returns the frozen shapes for the map", async () => {
    const res = await api.get("/api/hexes.geojson");
    expect(res.status).toBe(200);
    expect(res.type).toBe("application/geo+json");
  });
});

describe("GET /api/sangkats", () => {
  it("returns the 96 Sangkats with both names", async () => {
    const res = await api.get("/api/sangkats");
    expect(res.body.sangkats).toHaveLength(96);
    expect(res.body.sangkats[0]).toMatchObject({ name: "Tonle Basak", khan: "Chamkar Mon" });
    expect(res.body.sangkats[0].name_km).toBeTruthy();
  });
});

describe("GET /api/recommend", () => {
  it.each(["clinic", "school"] as const)("returns the frozen %s Top 5 in order", async (v) => {
    const res = await api.get(`/api/recommend?vertical=${v}`);
    const file = frozen("clean/top5.json") as Record<string, unknown>;
    expect(res.body.sites).toEqual(file[v]);
  });

  it("matches the numbers on the slides", async () => {
    const clinic = await api.get("/api/recommend?vertical=clinic&limit=1");
    const school = await api.get("/api/recommend?vertical=school&limit=1");
    expect(clinic.body.sites[0].newly_reached).toBe(14104);
    expect(school.body.sites[0].newly_reached).toBe(3448);
  });

  it.each(["", "?vertical=clinic&limit=6", "?vertical=clinic&limit=0"])(
    "refuses a bad request %s",
    async (query) => {
      expect((await api.get(`/api/recommend${query}`)).status).toBe(400);
    },
  );
});

describe("GET /api/analyze", () => {
  it("returns the frozen numbers of the hexagon under the point", async () => {
    const { lat, lon, hex } = firstClinicSite;
    const res = await api.get(`/api/analyze?lat=${lat}&lon=${lon}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ hex_id: hex, radius_m: 1000, measured_from: "hex_centre" });
    expect(res.body.clinic).toMatchObject({ newly_reached: 14104, people_within: 14996 });
  });

  it("agrees with the map layer in every hexagon at 1 km", async () => {
    for (const h of openData.hexes) {
      const area = openData.areaById.get(h.hex_id);
      expect(area?.health.radius["1000"].score).toBe(h.gap_score_clinic);
      expect(area?.education.radius["1000"].score).toBe(h.gap_score_school);
    }
  });

  it("says so when there is no data", async () => {
    const res = await api.get("/api/analyze?lat=13.36&lon=103.86");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("no_data");
  });

  it.each(["", "?lat=&lon=", "?lat=abc&lon=104.9", "?lat=11.5&lon=104.9&radius=700"])(
    "refuses a bad request %s",
    async (query) => {
      expect((await api.get(`/api/analyze${query}`)).status).toBe(400);
    },
  );
});

describe("business scores", () => {
  it("lists the highest scores with their competitor counts", async () => {
    const res = await api.get("/api/suitability?type=coffee_shop");
    const scores = res.body.areas.map((a: { room_score: number }) => a.room_score);
    expect(scores).toHaveLength(5);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(res.body.areas[0]).toHaveProperty("competitors");
  });

  it("never scores pharmacies", async () => {
    expect((await api.get("/api/suitability?type=pharmacy")).status).toBe(400);
    const res = await api.get(`/api/suitability/${firstClinicSite.hex}?type=pharmacy`);
    expect(res.status).toBe(200);
    expect(res.body.room_score).toBeNull();
  });

  it("refuses an unknown hexagon", async () => {
    expect((await api.get("/api/suitability/abc?type=restaurant")).status).toBe(400);
    const elsewhere = await api.get("/api/suitability/88754e6499fffff?type=restaurant");
    expect(elsewhere.status).toBe(404);
  });

  it("lists the place types", async () => {
    const res = await api.get("/api/place-types");
    expect(res.body.place_types).toHaveLength(3);
  });
});

describe("GET /api/explain", () => {
  it("fills the template with the frozen numbers", async () => {
    const res = await api.get(
      `/api/explain?engine=infrastructure&vertical=clinic&id=${firstClinicSite.hex}`,
    );
    expect(res.body.written_by).toBe("template");
    expect(res.body.text[0]).toBe(openData.top5.clinic[0]?.explanation_en[0]);
    expect(res.body.text[1]).toBe(openData.top5.clinic[0]?.explanation_en[1]);
  });

  it("refuses a missing engine", async () => {
    expect((await api.get(`/api/explain?id=${firstClinicSite.hex}`)).status).toBe(400);
  });
});

describe("sangkatAt", () => {
  it("finds every Sangkat from its label point", () => {
    for (const s of openData.sangkats) {
      expect(sangkatAt(openData.sangkatShapes, s.label_lat, s.label_lon)).toBe(s.sangkat_id);
    }
  });

  it("finds nothing outside Phnom Penh", () => {
    expect(sangkatAt(openData.sangkatShapes, 13.36, 103.86)).toBeUndefined();
  });
});
