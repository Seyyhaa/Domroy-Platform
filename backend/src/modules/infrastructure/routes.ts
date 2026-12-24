import { Router } from "express";
import { z } from "zod";
import type { OpenData } from "../../data/load.js";
import { HttpError, parse } from "../../middleware/errors.js";
import { latitude, limit, longitude, radius } from "../../data/params.js";
import { analyzePoint, hexLayer, verticals } from "./service.js";

const vertical = z.enum(verticals);

export function infrastructureRoutes(data: OpenData) {
  const router = Router();

  router.get("/hexes", (req, res) => {
    const query = parse(z.strictObject({ vertical: vertical.optional() }), req.query);
    res.json({
      meta: data.meta,
      hexes: query.vertical ? hexLayer(data.hexes, query.vertical) : data.hexes,
    });
  });

  // The same hexes as shapes for the map, exactly as frozen.
  router.get("/hexes.geojson", (_req, res) => {
    res.type("application/geo+json").send(data.hexesGeojson);
  });

  router.get("/sangkats", (_req, res) => {
    res.json({ sangkats: data.sangkats });
  });

  // The order comes from the file. Sorting by gap score would count neighbours twice.
  router.get("/recommend", (req, res) => {
    const query = parse(z.strictObject({ vertical, limit: limit(5, 5) }), req.query);
    res.json({
      meta: data.top5.meta,
      vertical: query.vertical,
      sites: data.top5[query.vertical].slice(0, query.limit),
    });
  });

  router.get("/analyze", (req, res) => {
    const query = parse(
      z.strictObject({ lat: latitude, lon: longitude, radius: radius.default("1000") }),
      req.query,
    );
    const result = analyzePoint(data, query.lat, query.lon, query.radius);
    if (!result) {
      throw new HttpError(404, "no_data", "There is no data here. Choose a place in Phnom Penh.");
    }
    res.json(result);
  });

  return router;
}
