import { randomUUID } from "node:crypto";
import { Router } from "express";
import type { Database } from "../db/open.js";
import { ApiError } from "../http/errors.js";
import { rateLimit, requireClient } from "../http/middleware.js";
import { Fields } from "../http/validate.js";
import type { ListingRepo } from "../listings/repo.js";

/** Saved properties and messages to agents. Each browser only sees its own. */
export function activityRoutes(db: Database, listings: ListingRepo): Router {
  const router = Router();
  const writes = rateLimit(60);
  const mustExist = (id: string, client: string) => {
    if (!listings.find(id, client)) throw new ApiError(404, "not_found", "This listing isn't here");
  };

  router.get("/saved", (req, res) => {
    const rows = db
      .prepare(
        "SELECT listing_id FROM saved_listings WHERE client = ? ORDER BY created_at DESC, rowid DESC",
      )
      .all(requireClient(req)) as { listing_id: string }[];
    res.json({ items: rows.map((row) => row.listing_id) });
  });

  router.put("/saved/:id", writes, (req, res) => {
    const client = requireClient(req);
    const id = req.params.id as string;
    mustExist(id, client);
    db.prepare(
      "INSERT OR IGNORE INTO saved_listings (client, listing_id, created_at) VALUES (?, ?, ?)",
    ).run(client, id, new Date().toISOString());
    res.sendStatus(204);
  });

  router.delete("/saved/:id", writes, (req, res) => {
    db.prepare("DELETE FROM saved_listings WHERE client = ? AND listing_id = ?").run(
      requireClient(req),
      req.params.id as string,
    );
    res.sendStatus(204);
  });

  router.get("/inquiries", (req, res) => {
    const items = db
      .prepare(
        `SELECT id, listing_id AS listingId, message, created_at AS createdAt
         FROM inquiries WHERE client = ? ORDER BY created_at DESC, rowid DESC LIMIT 200`,
      )
      .all(requireClient(req));
    res.json({ items });
  });

  router.post("/inquiries", writes, (req, res) => {
    const client = requireClient(req);
    const f = new Fields(req.body);
    const listingId = f.text("listingId", { max: 60 });
    const message = f.text("message", { max: 2000 });
    f.done();
    mustExist(listingId, client);
    const inquiry = { id: randomUUID(), listingId, message, createdAt: new Date().toISOString() };
    db.prepare(
      "INSERT INTO inquiries (id, client, listing_id, message, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(inquiry.id, client, listingId, message, inquiry.createdAt);
    res.status(201).json(inquiry);
  });

  return router;
}
