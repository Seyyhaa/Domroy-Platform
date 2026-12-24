import { Router } from "express";
import { z } from "zod";
import { hexAt } from "../../data/geo.js";
import type { OpenData } from "../../data/load.js";
import { hexId, latitude, limit, longitude, radius } from "../../data/params.js";
import { placesFrom } from "../../data/places.js";
import { HttpError, parse } from "../../middleware/errors.js";
import { businessTypes, countsAround, nearest, summary } from "./service.js";

const note =
  "Relative to other areas, not a chance of success. The real number of competitors can be higher.";
const placesNote =
  "Places found in open data. Some are missing, and some may have closed or moved.";
const attribution =
  "© OpenStreetMap contributors (ODbL), Overture Maps Foundation, Open Development Cambodia";

const oneOf = (ids: string[], message: string) =>
  z.string().refine((id) => ids.includes(id), message);

export function businessRoutes(data: OpenData) {
  const router = Router();
  const offered = businessTypes(data);
  const anyType = oneOf(
    offered.map((t) => t.id),
    "choose a type from /api/place-types",
  );
  const scoredType = oneOf(
    offered.filter((t) => t.has_score).map((t) => t.id),
    "choose a type with has_score true from /api/place-types",
  );
  const mappedType = oneOf(
    data.places.types.map((t) => t.id),
    "choose a type from /api/place-types or /api/nearby",
  );

  const checkInside = (lat: number, lon: number) => {
    if (!data.areaById.has(hexAt(lat, lon))) {
      throw new HttpError(404, "no_data", "There is no data here. Choose a place in Phnom Penh.");
    }
  };

  router.get("/place-types", (_req, res) => {
    res.json({ groups: data.places.groups, place_types: offered });
  });

  router.get("/sources", (_req, res) => {
    res.json({ attribution, sources: [...data.places.sources, ...data.openLayers.sources] });
  });

  // Every place of one type around a point, for pins on the map.
  router.get("/places", (req, res) => {
    const query = parse(
      z.strictObject({
        type: mappedType,
        lat: latitude,
        lon: longitude,
        radius: radius.default("1000"),
        limit: limit(500, 2000),
      }),
      req.query,
    );
    checkInside(query.lat, query.lon);
    const within = placesFrom(data.places, query.type, query.lat, query.lon).filter(
      (p) => p.distance_m <= Number(query.radius),
    );
    res.json({
      type: query.type,
      radius_m: Number(query.radius),
      note: placesNote,
      attribution,
      total: within.length,
      places: within.slice(0, query.limit),
    });
  });

  // What is around a point: a count for every type.
  router.get("/nearby", (req, res) => {
    const query = parse(
      z.strictObject({ lat: latitude, lon: longitude, radius: radius.default("1000") }),
      req.query,
    );
    checkInside(query.lat, query.lon);
    res.json({
      radius_m: Number(query.radius),
      measured_from: "point",
      note: placesNote,
      attribution,
      groups: countsAround(data, query.lat, query.lon, Number(query.radius)),
    });
  });

  router.get("/suitability", (req, res) => {
    const query = parse(
      z.strictObject({
        type: scoredType,
        radius: radius.default("1000"),
        limit: limit(5, 1000),
      }),
      req.query,
    );
    const areas = data.businessAreas
      .map((area) => summary(data, area, query.type, query.radius))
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
      z.strictObject({ type: anyType, radius: radius.default("1000") }),
      req.query,
    );
    const area = data.businessById.get(id);
    if (!area) throw new HttpError(404, "no_data", "There is no data for this hexagon.");
    res.json({
      type: query.type,
      radius_m: Number(query.radius),
      note,
      ...summary(data, area, query.type, query.radius),
      nearest: nearest(data, area, query.type),
    });
  });

  return router;
}
