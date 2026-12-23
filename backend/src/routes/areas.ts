import { Router } from "express";
import type { Database } from "../db/open.js";

export function areaRoutes(db: Database): Router {
  const router = Router();

  router.get("/areas", (_req, res) => {
    const scores = db.prepare(
      `SELECT category, score, demand, access, room, competitors, direct
       FROM area_scores WHERE area_id = ? ORDER BY rowid`,
    );
    const areas = db.prepare("SELECT * FROM areas ORDER BY rowid").all() as { id: string }[];
    res.json({
      items: areas.map((area) => ({ ...area, scores: scores.all(area.id) })),
      isDemo: true,
    });
  });

  /** For deploy checks: the plain /api/health answers even when the database is down. */
  router.get("/health/ready", (_req, res) => {
    const { listings } = db.prepare("SELECT count(*) AS listings FROM listings").get() as {
      listings: number;
    };
    res.json({ status: "ok", listings });
  });

  return router;
}
