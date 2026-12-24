import { ObjectId, type Db } from "mongodb";
import { hexAt, sangkatAt } from "../../data/geo.js";
import type { SangkatShape } from "../../data/load.js";
import { HttpError } from "../../middleware/errors.js";
import type { CurrentUser } from "../auth/guards.js";
import { isDuplicate, listingRepo, type ListingDoc } from "./repo.js";
import type { ListingChange, ListingSearch, NewListing } from "./schema.js";

const HOURLY_LIMIT = 5;

/** What everyone may see. The owner's account id stays on the server. */
export const publicListing = (doc: ListingDoc) => ({
  id: doc._id.toHexString(),
  transaction_type: doc.transaction_type,
  property_type: doc.property_type,
  price_usd: doc.price_usd,
  size_m2: doc.size_m2,
  lat: doc.location.coordinates[1],
  lon: doc.location.coordinates[0],
  h3_id: doc.h3_id,
  sangkat_id: doc.sangkat_id,
  contact: doc.contact,
  is_demo: doc.is_demo,
  status: doc.status,
  created_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

/** The hexagon and Sangkat always come from the pin, never from the request. */
export function placeFromPin(shapes: SangkatShape[], lat: number, lon: number) {
  const sangkat_id = sangkatAt(shapes, lat, lon);
  if (!sangkat_id) {
    throw new HttpError(400, "outside_city", "The pin must be inside Phnom Penh.");
  }
  const location: ListingDoc["location"] = { type: "Point", coordinates: [lon, lat] };
  return { location, h3_id: hexAt(lat, lon), sangkat_id };
}

type KeyParts = Pick<
  ListingDoc,
  "owner_id" | "location" | "price_usd" | "transaction_type" | "property_type"
>;
export const dedupeKey = (d: KeyParts) =>
  [
    d.owner_id ?? "demo",
    ...d.location.coordinates.map((c) => c.toFixed(5)),
    d.transaction_type,
    d.property_type,
    d.price_usd,
  ].join("|");

const duplicate = () =>
  new HttpError(409, "duplicate", "You already have an active listing like this one.");

export function marketplace(db: Db, shapes: SangkatShape[]) {
  const repo = listingRepo(db);

  return {
    search: async (query: ListingSearch) => (await repo.search(query)).map(publicListing),
    ownedBy: async (user: CurrentUser) => (await repo.ownedBy(user.id)).map(publicListing),

    async get(id: string, user?: CurrentUser) {
      const doc = await repo.find(id);
      const maySee = doc?.status === "active" || (user && doc?.owner_id === user.id);
      if (!doc || !(maySee || user?.role === "admin")) {
        throw new HttpError(404, "not_found", "This listing does not exist or is not active.");
      }
      return publicListing(doc);
    },

    async create(user: CurrentUser, input: NewListing) {
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
      if (user.role !== "admin" && (await repo.countSince(user.id, hourAgo)) >= HOURLY_LIMIT) {
        throw new HttpError(
          429,
          "too_many",
          `You can add ${HOURLY_LIMIT} listings an hour. Please try again later.`,
        );
      }
      const { lat, lon, ...details } = input;
      const now = new Date();
      const place = placeFromPin(shapes, lat, lon);
      const doc: ListingDoc = {
        _id: new ObjectId(),
        owner_id: user.id,
        ...details,
        ...place,
        status: "active",
        locked: false,
        is_demo: false,
        dedupe_key: dedupeKey({ owner_id: user.id, ...details, ...place }),
        created_at: now,
        updated_at: now,
      };
      try {
        await repo.insert(doc);
      } catch (error) {
        throw isDuplicate(error) ? duplicate() : error;
      }
      return publicListing(doc);
    },

    async change(user: CurrentUser, id: string, input: ListingChange) {
      const doc = await repo.find(id);
      const isOwner = doc?.owner_id === user.id;
      const isAdmin = user.role === "admin";
      // Someone else's inactive listing looks the same as one that does not exist.
      if (!doc || (!isOwner && !isAdmin && doc.status !== "active")) {
        throw new HttpError(404, "not_found", "This listing does not exist.");
      }
      if (!isOwner && !isAdmin) {
        throw new HttpError(403, "not_allowed", "You can only change your own listings.");
      }
      if (doc.locked && !isAdmin && input.status === "active") {
        throw new HttpError(403, "locked", "An admin took this listing down.");
      }
      const { lat, lon, ...details } = input;
      const next: ListingDoc = {
        ...doc,
        ...details,
        ...(lat !== undefined && lon !== undefined && placeFromPin(shapes, lat, lon)),
        updated_at: new Date(Math.max(Date.now(), doc.updated_at.getTime() + 1)),
      };
      if (isAdmin && input.status) next.locked = input.status === "inactive" && !isOwner;
      next.dedupe_key = dedupeKey(next);
      try {
        if (!(await repo.replace(next, doc.updated_at))) {
          throw new HttpError(409, "changed", "This listing just changed. Reload and try again.");
        }
      } catch (error) {
        throw isDuplicate(error) ? duplicate() : error;
      }
      return publicListing(next);
    },
  };
}
