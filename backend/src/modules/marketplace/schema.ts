import { z } from "zod";
import { hexId, queryNumber } from "../../data/params.js";
import { isContact, plainText } from "../../middleware/plain-text.js";

export const transactionTypes = ["rent", "sale"] as const;
export const propertyTypes = ["house", "apartment", "land", "shop_house", "commercial"] as const;
export const statuses = ["active", "inactive"] as const;

const price = z.number().positive().max(1_000_000_000);
const size = z.number().positive().max(10_000_000);
const contact = plainText(z.string().trim().max(120)).refine(
  isContact,
  "must be an email or a phone number",
);

const title = plainText(z.string().trim().max(100));
const description = plainText(z.string().trim().max(1000));
const features = z.array(plainText(z.string().trim().min(1).max(40))).max(12);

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
export const newListing = z.strictObject({
  ...fields,
  title: title.default(""),
  description: description.default(""),
  features: features.default([]),
  /** An inactive listing is a draft that only its owner sees. */
  status: z.enum(statuses).default("active"),
});
export const listingChange = z
  .strictObject({ ...fields, title, description, features, status: z.enum(statuses) })
  .partial()
  .refine((c) => Object.keys(c).length > 0, "nothing to change")
  .refine((c) => (c.lat === undefined) === (c.lon === undefined), "send lat and lon together");

export const MAX_PHOTOS = 4;
/** Room for four photos of 300 KB, written as base64 text. */
export const PHOTO_BODY_LIMIT = "1700kb";
/** Each item is a new JPEG as base64, or the id of a photo that stays. */
export const photoSet = z.strictObject({
  photos: z.array(z.string().min(24).max(410_000)).max(MAX_PHOTOS),
});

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
