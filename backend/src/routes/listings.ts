import { randomUUID } from "node:crypto";
import { Router } from "express";
import { ApiError } from "../http/errors.js";
import { clientId, rateLimit, requireClient } from "../http/middleware.js";
import { Fields } from "../http/validate.js";
import { MAP_HEIGHT, MAP_WIDTH } from "../geo.js";
import type { PhotoStore } from "../listings/photos.js";
import type { ListingRepo } from "../listings/repo.js";
import {
  deals,
  propertyTypes,
  sorts,
  statuses,
  type Listing,
  type ListingInput,
  type ListingQuery,
  type Pin,
} from "../listings/types.js";

const MAX_PRICE = 1_000_000_000;
const MAX_SIZE = 1_000_000;

export function readQuery(input: unknown, defaultSize = 24): ListingQuery {
  const f = new Fields(input);
  const price = (name: string) => f.number(name, { min: 0, max: MAX_PRICE, query: true });
  const size = (name: string) => f.number(name, { min: 0, max: MAX_SIZE, query: true });
  const query: ListingQuery = {
    sort: f.has("sort") ? f.oneOf("sort", sorts) : "new",
    page: f.has("page") ? f.number("page", { min: 1, max: 100_000, whole: true, query: true }) : 1,
    pageSize: f.has("pageSize")
      ? f.number("pageSize", { min: 1, max: 100, whole: true, query: true })
      : defaultSize,
  };
  if (f.has("deal")) query.deal = f.oneOf("deal", deals);
  if (f.has("type")) query.type = f.oneOf("type", propertyTypes);
  if (f.has("areaId")) query.areaId = f.text("areaId", { max: 60 });
  if (f.has("minPrice")) query.minPrice = price("minPrice");
  if (f.has("maxPrice")) query.maxPrice = price("maxPrice");
  if (f.has("minSize")) query.minSize = size("minSize");
  if (f.has("maxSize")) query.maxSize = size("maxSize");
  if (f.has("verified")) query.verified = f.oneOf("verified", ["true", "false"]) === "true";
  if (f.has("q")) query.q = f.text("q", { min: 0, max: 100 });
  if (f.has("ids"))
    query.ids = f.text("ids", { min: 0, max: 4000 }).split(",").filter(Boolean).slice(0, 100);
  if (f.has("bbox")) {
    const [south = NaN, west = NaN, north = NaN, east = NaN] = f
      .text("bbox", { max: 120 })
      .split(",")
      .map(Number);
    if (![south, west, north, east].every(Number.isFinite))
      f.fail("bbox", "Must be four numbers: south,west,north,east");
    else if (south > north || west > east) f.fail("bbox", "Order must be south,west,north,east");
    else query.bbox = { south, west, north, east };
  }
  f.done();
  return query;
}

/** Fills missing fields from `current`, so PATCH can send only what changed. */
function readListing(input: unknown, current?: Listing): ListingInput {
  const f = new Fields(input);
  const keep = <K extends keyof ListingInput>(
    name: K,
    read: () => ListingInput[K],
  ): ListingInput[K] => (current && !f.has(name) ? current[name] : read());
  const listing: ListingInput = {
    title: keep("title", () => f.text("title", { max: 120 })),
    type: keep("type", () => f.oneOf("type", propertyTypes)),
    deal: keep("deal", () => f.oneOf("deal", deals)),
    price: keep("price", () => f.number("price", { min: 1, max: MAX_PRICE })),
    size: keep("size", () => f.number("size", { min: 1, max: MAX_SIZE })),
    areaId: keep("areaId", () => f.text("areaId", { max: 60 })),
    x: keep("x", () => f.number("x", { min: 0, max: MAP_WIDTH })),
    y: keep("y", () => f.number("y", { min: 0, max: MAP_HEIGHT })),
    agent: keep("agent", () => f.text("agent", { max: 200 })),
    features: keep("features", () =>
      f.has("features") ? f.texts("features", { maxItems: 20, maxLength: 80 }) : [],
    ),
    description: keep("description", () =>
      f.has("description") ? f.text("description", { min: 0, max: 2000 }) : "",
    ),
    status: keep("status", () => (f.has("status") ? f.oneOf("status", statuses) : "Published")),
    photos: keep("photos", () =>
      f.has("photos") ? f.texts("photos", { maxItems: 4, maxLength: 3_000_000 }) : [],
    ),
  };
  if (f.has("verified")) f.fail("verified", "Only Domroy can set this");
  f.done();
  return listing;
}

export const toPin = (l: Listing): Pin => ({
  id: l.id,
  lat: l.lat,
  lng: l.lng,
  title: l.title,
  category: "property",
  imageUrl: l.imageUrl,
  price: l.price,
  deal: l.deal,
});

export function listingRoutes(repo: ListingRepo, photos: PhotoStore): Router {
  const router = Router();
  const writes = rateLimit(60);

  const areaOf = (input: ListingInput) => {
    const area = repo.area(input.areaId);
    if (!area)
      throw new ApiError(400, "invalid", "Some fields need fixing", { areaId: "Unknown area" });
    return area;
  };
  const visible = (id: string, client: string | null) => {
    const listing = repo.find(id, client);
    if (!listing) throw new ApiError(404, "not_found", "This listing isn't here");
    return listing;
  };
  const owned = (id: string, client: string) => {
    const listing = visible(id, client);
    if (!listing.mine)
      throw new ApiError(403, "not_yours", "Only the person who added this listing can change it");
    return listing;
  };

  router.get("/listings", (req, res) => {
    const query = readQuery(req.query);
    const { items, total } = repo.search(query, clientId(req));
    const { page, pageSize } = query;
    res.json({ items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
  });

  router.get("/pins", (req, res) => {
    const { items, total } = repo.search(readQuery(req.query, 100), null);
    res.json({ items: items.map(toPin), total });
  });

  router.get("/listings/:id", (req, res) => {
    res.json(visible(req.params.id, clientId(req)));
  });

  router.post("/listings", writes, (req, res) => {
    const owner = requireClient(req);
    const input = readListing(req.body);
    const area = areaOf(input);
    const wanted = (req.body as { id?: unknown }).id;
    if (
      wanted !== undefined &&
      !(typeof wanted === "string" && /^mine-[a-z0-9]{6,30}$/.test(wanted))
    ) {
      throw new ApiError(400, "invalid", "Some fields need fixing", {
        id: "Leave this out, or send the ID the app made",
      });
    }
    const id = wanted ?? `mine-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
    if (repo.exists(id)) throw new ApiError(409, "exists", "A listing with this ID already exists");
    const saved = photos.save(input.photos);
    try {
      repo.insert(id, owner, { ...input, photos: saved }, area);
    } catch (error) {
      photos.remove(saved);
      throw error;
    }
    res.status(201).location(`/api/listings/${id}`).json(repo.find(id, owner));
  });

  router.patch("/listings/:id", writes, (req, res) => {
    const client = requireClient(req);
    const current = owned(req.params.id as string, client);
    const input = readListing(req.body, current);
    const area = areaOf(input);
    const saved = photos.save(input.photos, current.photos);
    repo.update(current.id, { ...input, photos: saved }, area);
    photos.remove(current.photos.filter((url) => !saved.includes(url)));
    res.json(repo.find(current.id, client));
  });

  router.delete("/listings/:id", writes, (req, res) => {
    const current = owned(req.params.id as string, requireClient(req));
    repo.delete(current.id);
    photos.remove(current.photos);
    res.sendStatus(204);
  });

  return router;
}
