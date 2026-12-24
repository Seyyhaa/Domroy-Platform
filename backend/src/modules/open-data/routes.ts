import { Router } from "express";
import { z } from "zod";
import type { OpenData } from "../../data/load.js";
import { hexId, radius } from "../../data/params.js";
import { HttpError, parse } from "../../middleware/errors.js";

/** Map layers from Open Development Cambodia. Shown beside the scores, never part of them. */
export function openDataRoutes(data: OpenData) {
  const router = Router();
  const { attribution, city, layers, areaByHex, geojson } = data.openLayers;

  router.get("/open-data", (_req, res) => {
    res.json({ attribution, city, layers });
  });

  router.get("/open-data/layers/:id", (req, res) => {
    const shapes = geojson.get(req.params.id);
    if (!shapes) throw new HttpError(404, "not_found", "Choose a layer from /api/open-data.");
    res.type("application/geo+json").send(shapes);
  });

  router.get("/open-data/areas/:hexId", (req, res) => {
    const id = parse(hexId, req.params.hexId);
    const query = parse(z.strictObject({ radius: radius.default("1000") }), req.query);
    const area = areaByHex.get(id);
    if (!area) throw new HttpError(404, "no_data", "There is no data for this hexagon.");
    const { radius: byRadius, ...rest } = area;
    res.json({
      hex_id: id,
      radius_m: Number(query.radius),
      measured_from: "hex_centre",
      attribution,
      ...rest,
      ...byRadius[query.radius],
      city,
    });
  });

  return router;
}
