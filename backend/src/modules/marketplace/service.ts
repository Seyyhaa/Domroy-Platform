import { ObjectId, type Db } from "mongodb";
import { hexAt, sangkatAt } from "../../data/geo.js";
import type { SangkatShape } from "../../data/load.js";
import { HttpError } from "../../middleware/errors.js";
import type { CurrentUser } from "../auth/guards.js";
import { isDuplicate, listingRepo, type ListingDoc } from "./repo.js";
import type { ListingChange, ListingSearch, NewListing } from "./schema.js";

const HOURLY_LIMIT = 5;

/**
 * What everyone may see. The owner's account id stays on the server. The contact is asked for
 * one listing at a time, so nobody can collect every owner's phone number from a search.
 */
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
  title: doc.title ?? "",
  description: doc.description ?? "",
  features: doc.features ?? [],
  photos: (doc.photo_ids ?? []).map((id) => `/api/photos/${id.toHexString()}`),
  is_demo: doc.is_demo,
  status: doc.status,
  created_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

/** For the owner and admins, who edit the contact. */
const ownListing = (doc: ListingDoc) => ({ ...publicListing(doc), contact: doc.contact });

/** The hexagon and Sangkat always come from the pin, never from the request. */
export function placeFromPin(shapes: SangkatShape[], lat: number, lon: number) {
  const sangkat_id = sangkatAt(shapes, lat, lon);
  if (!sangkat_id) {
    throw new HttpError(400, "outside_city", "The pin must be inside Phnom Penh.");
  }
  const location: ListingDoc["location"] = { type: "Point", coordinates: [lon, lat] };
  return { location, h3_id: hexAt(lat, lon), sangkat_id };
}

const MAX_PHOTO_BYTES = 300 * 1024;
/** The website sends small JPEG files. Anything else is refused. */
function jpegFrom(text: string) {
  const bytes = Buffer.from(text, "base64");
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isJpeg || bytes.length > MAX_PHOTO_BYTES) {
    throw new HttpError(400, "bad_photo", "Photos must be JPEG files under 300 KB.");
  }
  return bytes;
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

  /** Finds a listing this person may change, or says why not. */
  async function changeable(user: CurrentUser, id: string) {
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
    return { doc, isOwner, isAdmin };
  }
  /** Finds a listing this person may see. */
  async function visible(id: string, user?: CurrentUser) {
    const doc = await repo.find(id);
    const mayEdit = user !== undefined && (doc?.owner_id === user.id || user.role === "admin");
    if (!doc || (doc.status !== "active" && !mayEdit)) {
      throw new HttpError(404, "not_found", "This listing does not exist or is not active.");
    }
    return { doc, mayEdit };
  }
  const nextUpdate = (doc: ListingDoc) =>
    new Date(Math.max(Date.now(), doc.updated_at.getTime() + 1));
  const changed = () =>
    new HttpError(409, "changed", "This listing just changed. Reload and try again.");

  return {
    search: async (query: ListingSearch) => (await repo.search(query)).map(publicListing),
    ownedBy: async (user: CurrentUser) => (await repo.ownedBy(user.id)).map(ownListing),

    async get(id: string, user?: CurrentUser) {
      const { doc, mayEdit } = await visible(id, user);
      return mayEdit ? ownListing(doc) : publicListing(doc);
    },
    contact: async (id: string, user?: CurrentUser) => (await visible(id, user)).doc.contact,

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
      return ownListing(doc);
    },

    async change(user: CurrentUser, id: string, input: ListingChange) {
      const { doc, isOwner, isAdmin } = await changeable(user, id);
      if (doc.locked && !isAdmin && input.status === "active") {
        throw new HttpError(403, "locked", "An admin took this listing down.");
      }
      const { lat, lon, ...details } = input;
      const next: ListingDoc = {
        ...doc,
        ...details,
        ...(lat !== undefined && lon !== undefined && placeFromPin(shapes, lat, lon)),
        updated_at: nextUpdate(doc),
      };
      if (isAdmin && input.status) next.locked = input.status === "inactive" && !isOwner;
      next.dedupe_key = dedupeKey(next);
      try {
        if (!(await repo.replace(next, doc.updated_at))) {
          throw changed();
        }
      } catch (error) {
        throw isDuplicate(error) ? duplicate() : error;
      }
      return ownListing(next);
    },

    async remove(user: CurrentUser, id: string) {
      const { doc } = await changeable(user, id);
      await repo.remove(doc._id);
    },

    /** Makes the listing show exactly these photos, in this order. */
    async setPhotos(user: CurrentUser, id: string, wanted: string[]) {
      const { doc } = await changeable(user, id);
      const before = (doc.photo_ids ?? []).map((p) => p.toHexString());
      const added = new Map<string, Buffer>();
      const ids = wanted.map((item) => {
        if (before.includes(item)) return item;
        const photoId = new ObjectId().toHexString();
        added.set(photoId, jpegFrom(item));
        return photoId;
      });
      const next: ListingDoc = {
        ...doc,
        photo_ids: [...new Set(ids)].map((p) => new ObjectId(p)),
        updated_at: nextUpdate(doc),
      };
      await repo.addPhotos(doc._id, added);
      if (!(await repo.replace(next, doc.updated_at))) {
        await repo.removePhotos(
          doc._id,
          [...added.keys()].map((p) => new ObjectId(p)),
        );
        throw changed();
      }
      const gone = before.filter((p) => !ids.includes(p)).map((p) => new ObjectId(p));
      await repo.removePhotos(doc._id, gone);
      return ownListing(next);
    },

    /** A photo is as private as its listing. */
    async photo(id: string, user?: CurrentUser) {
      const photo = await repo.findPhoto(id);
      const doc = photo && (await repo.find(photo.listing_id.toHexString()));
      const isPublic = doc?.status === "active";
      if (!photo || !(isPublic || (user && (doc?.owner_id === user.id || user.role === "admin")))) {
        throw new HttpError(404, "not_found", "This photo does not exist.");
      }
      return { bytes: Buffer.from(photo.data.buffer), isPublic };
    },
  };
}
