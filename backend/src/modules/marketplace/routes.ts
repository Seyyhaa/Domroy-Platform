import { Router } from "express";
import type { Db } from "mongodb";
import type { SangkatShape } from "../../data/load.js";
import { parse } from "../../middleware/errors.js";
import type { Auth } from "../auth/auth.js";
import { currentUser, requireRole, requireUser } from "../auth/guards.js";
import { listingChange, listingSearch, newListing } from "./schema.js";
import { marketplace } from "./service.js";

export function marketplaceRoutes(auth: Auth, db: Db, shapes: SangkatShape[]) {
  const router = Router();
  const market = marketplace(db, shapes);

  router.get("/listings", async (req, res) => {
    const query = parse(listingSearch, req.query);
    const search_mode = query.h3_id ? "hex" : query.sangkat_id ? "sangkat" : "city";
    res.json({ search_mode, listings: await market.search(query) });
  });

  router.get("/listings/:id", async (req, res) => {
    res.json({ listing: await market.get(req.params.id, await currentUser(auth, req)) });
  });

  router.post("/listings", async (req, res) => {
    const user = await requireRole(auth, req, ["landlord", "broker", "admin"]);
    res.status(201).json({ listing: await market.create(user, parse(newListing, req.body)) });
  });

  router.patch("/listings/:id", async (req, res) => {
    const user = await requireRole(auth, req, ["landlord", "broker", "admin"]);
    const change = parse(listingChange, req.body);
    res.json({ listing: await market.change(user, req.params.id, change) });
  });

  router.get("/me/listings", async (req, res) => {
    const user = await requireUser(auth, req);
    res.json({ listings: await market.ownedBy(user) });
  });

  return router;
}
