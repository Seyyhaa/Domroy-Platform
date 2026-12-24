import { z } from "zod";
import { hexId, queryNumber } from "../../data/params.js";

export const transactionTypes = ["rent", "sale"] as const;
export const propertyTypes = ["house", "apartment", "land", "shop_house", "commercial"] as const;
export const statuses = ["active", "inactive"] as const;

const price = z.number().positive().max(1_000_000_000);
const size = z.number().positive().max(10_000_000);
const contact = z.string().trim().min(5, "is too short").max(120);

const fields = {
  transaction_type: z.enum(transactionTypes),
  property_type: z.enum(propertyTypes),
  price_usd: price,
  size_m2: size,
  contact,
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
};

// Strict: a request that sends owner_id, is_demo, h3_id or sangkat_id is refused.
export const newListing = z.strictObject(fields);
export const listingChange = z
  .strictObject({ ...fields, status: z.enum(statuses) })
  .partial()
  .refine((c) => Object.keys(c).length > 0, "nothing to change")
  .refine((c) => (c.lat === undefined) === (c.lon === undefined), "send lat and lon together");

const sangkatId = z.string().regex(/^sk-\d{6}$/, "not a Sangkat id");
export const listingSearch = z
  .strictObject({
    h3_id: hexId.optional(),
    sangkat_id: sangkatId.optional(),
    transaction_type: z.enum(transactionTypes).optional(),
    property_type: z.enum(propertyTypes).optional(),
    min_price: queryNumber.optional(),
    max_price: queryNumber.optional(),
    min_size: queryNumber.optional(),
    max_size: queryNumber.optional(),
  })
  .refine((q) => !(q.h3_id && q.sangkat_id), "search by h3_id or sangkat_id, not both");

export type NewListing = z.infer<typeof newListing>;
export type ListingChange = z.infer<typeof listingChange>;
export type ListingSearch = z.infer<typeof listingSearch>;
