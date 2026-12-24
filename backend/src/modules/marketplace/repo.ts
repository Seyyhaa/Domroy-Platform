import { Binary, MongoServerError, ObjectId, type Db, type Filter } from "mongodb";
import type { ListingSearch, NewListing } from "./schema.js";

export type ListingDoc = {
  _id: ObjectId;
  /** Empty for the invented demo listings. */
  owner_id: string | null;
  transaction_type: NewListing["transaction_type"];
  property_type: NewListing["property_type"];
  price_usd: number;
  size_m2: number;
  location: { type: "Point"; coordinates: [lon: number, lat: number] };
  h3_id: string;
  sangkat_id: string;
  contact: string;
  /** Missing on listings made before these fields existed. */
  title?: string;
  description?: string;
  features?: string[];
  photo_ids?: ObjectId[];
  status: "active" | "inactive";
  /** Set when an admin takes a listing down, so its owner cannot put it back. */
  locked: boolean;
  is_demo: boolean;
  /** Same owner, place, price and type. Two active listings cannot share it. */
  dedupe_key: string;
  created_at: Date;
  updated_at: Date;
};

/** Photos live apart from listings, so a search never loads them. */
export type PhotoDoc = { _id: ObjectId; listing_id: ObjectId; data: Binary };

const PAGE = 100;
const range = (min?: number, max?: number) =>
  min === undefined && max === undefined
    ? undefined
    : { ...(min !== undefined && { $gte: min }), ...(max !== undefined && { $lte: max }) };

export const isDuplicate = (error: unknown) =>
  error instanceof MongoServerError && error.code === 11000;

export function listingRepo(db: Db) {
  const listings = db.collection<ListingDoc>("listings");
  const photos = db.collection<PhotoDoc>("listing_photos");
  return {
    search(query: ListingSearch) {
      const price = range(query.min_price, query.max_price);
      const size = range(query.min_size, query.max_size);
      const filter: Filter<ListingDoc> = {
        status: "active",
        ...(query.h3_id && { h3_id: query.h3_id }),
        ...(query.sangkat_id && { sangkat_id: query.sangkat_id }),
        ...(query.transaction_type && { transaction_type: query.transaction_type }),
        ...(query.property_type && { property_type: query.property_type }),
        ...(price && { price_usd: price }),
        ...(size && { size_m2: size }),
      };
      return listings.find(filter).sort({ created_at: -1, _id: -1 }).limit(PAGE).toArray();
    },
    ownedBy: (ownerId: string) =>
      listings.find({ owner_id: ownerId }).sort({ updated_at: -1 }).limit(PAGE).toArray(),
    find: (id: string) =>
      ObjectId.isValid(id) ? listings.findOne({ _id: new ObjectId(id) }) : Promise.resolve(null),
    countSince: (ownerId: string, since: Date) =>
      listings.countDocuments({ owner_id: ownerId, created_at: { $gte: since } }),
    insert: (doc: ListingDoc) => listings.insertOne(doc),
    findPhoto: (id: string) =>
      ObjectId.isValid(id) ? photos.findOne({ _id: new ObjectId(id) }) : Promise.resolve(null),
    async addPhotos(listingId: ObjectId, images: Map<string, Buffer>) {
      if (!images.size) return;
      await photos.insertMany(
        [...images].map(([id, bytes]) => ({
          _id: new ObjectId(id),
          listing_id: listingId,
          data: new Binary(bytes),
        })),
      );
    },
    async remove(id: ObjectId) {
      await listings.deleteOne({ _id: id });
      await photos.deleteMany({ listing_id: id });
    },
    removePhotos: (listingId: ObjectId, ids: ObjectId[]) =>
      photos.deleteMany({ listing_id: listingId, _id: { $in: ids } }),
    /** Saves only if nobody changed the listing since it was read. */
    async replace(doc: ListingDoc, readAt: Date) {
      const result = await listings.replaceOne({ _id: doc._id, updated_at: readAt }, doc);
      return result.matchedCount === 1;
    },
  };
}
