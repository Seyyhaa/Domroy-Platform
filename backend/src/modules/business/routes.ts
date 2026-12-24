import { Router } from "express";
import { z } from "zod";
import type { BusinessArea, OpenData, RadiusKey } from "../../data/load.js";
import { hexId, limit, radius } from "../../data/params.js";
import { HttpError, parse } from "../../middleware/errors.js";

const placeTypes = [
  { id: "coffee_shop", name: "Coffee shop", has_score: true },
  { id: "restaurant", name: "Restaurant", has_score: true },
  {
    id: "pharmacy",
    name: "Pharmacy",
    has_score: false,
    note: "Too many pharmacies are missing from the open data to score this type.",
  },
] as const;

type PlaceType = (typeof placeTypes)[number]["id"];
const placeType = z.enum(["coffee_shop", "restaurant", "pharmacy"]);
const note =
  "Relative to other areas, not a chance of success. The real number of competitors can be higher.";

const summary = (area: BusinessArea, type: PlaceType, key: RadiusKey) => ({
  hex_id: area.cell,
  centre: { lat: area.lat, lon: area.lon },
  sangkat: area.sangkat,
  khan: area.khan,
  ...area[type].radius[key],
});

export function businessRoutes(data: OpenData) {
  const router = Router();

  router.get("/place-types", (_req, res) => {
    res.json({ place_types: placeTypes });
  });

  router.get("/suitability", (req, res) => {
    const query = parse(
      z.strictObject({
        type: z.enum(["coffee_shop", "restaurant"], "choose coffee_shop or restaurant"),
        radius: radius.default("1000"),
        limit: limit(5, 1000),
      }),
      req.query,
    );
    const areas = data.businessAreas
      .map((area) => summary(area, query.type, query.radius))
      .filter((area) => area.room_score !== null)
      .sort(
        (a, b) =>
          (b.room_score ?? 0) - (a.room_score ?? 0) ||
          (b.residents_per_shop ?? 0) - (a.residents_per_shop ?? 0) ||
          a.hex_id.localeCompare(b.hex_id),
      )
      .slice(0, query.limit);
    res.json({ type: query.type, radius_m: Number(query.radius), note, areas });
  });

  router.get("/suitability/:hexId", (req, res) => {
    const id = parse(hexId, req.params.hexId);
    const query = parse(
      z.strictObject({ type: placeType, radius: radius.default("1000") }),
      req.query,
    );
    const area = data.businessById.get(id);
    if (!area) throw new HttpError(404, "no_data", "There is no data for this hexagon.");
    res.json({
      type: query.type,
      radius_m: Number(query.radius),
      note,
      ...summary(area, query.type, query.radius),
      nearest: area[query.type].nearest,
    });
  });

  return router;
}
