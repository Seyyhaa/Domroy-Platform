// MongoDB's $jsonSchema uses exclusiveMinimum as a true/false flag next to minimum.
const number = { bsonType: ["int", "long", "double"], minimum: 0, exclusiveMinimum: true };

export async function up(db) {
  await db.createCollection("listings", {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        additionalProperties: false,
        required: [
          "_id",
          "owner_id",
          "transaction_type",
          "property_type",
          "price_usd",
          "size_m2",
          "location",
          "h3_id",
          "sangkat_id",
          "contact",
          "status",
          "locked",
          "is_demo",
          "dedupe_key",
          "created_at",
          "updated_at",
        ],
        properties: {
          _id: { bsonType: "objectId" },
          owner_id: { bsonType: ["string", "null"] },
          transaction_type: { enum: ["rent", "sale"] },
          property_type: { enum: ["house", "apartment", "land", "shop_house", "commercial"] },
          price_usd: number,
          size_m2: number,
          location: {
            bsonType: "object",
            required: ["type", "coordinates"],
            properties: {
              type: { enum: ["Point"] },
              coordinates: { bsonType: "array", minItems: 2, maxItems: 2 },
            },
          },
          h3_id: { bsonType: "string" },
          sangkat_id: { bsonType: "string" },
          contact: { bsonType: "string", maxLength: 120 },
          status: { enum: ["active", "inactive"] },
          locked: { bsonType: "bool" },
          is_demo: { bsonType: "bool" },
          dedupe_key: { bsonType: "string" },
          created_at: { bsonType: "date" },
          updated_at: { bsonType: "date" },
        },
      },
    },
  });
  await db.collection("listings").createIndexes([
    { key: { location: "2dsphere" }, name: "location" },
    { key: { h3_id: 1, status: 1, created_at: -1 }, name: "by_hex" },
    { key: { sangkat_id: 1, status: 1, created_at: -1 }, name: "by_sangkat" },
    { key: { status: 1, created_at: -1 }, name: "newest" },
    { key: { owner_id: 1, updated_at: -1 }, name: "by_owner" },
    {
      key: { dedupe_key: 1 },
      name: "one_active_copy",
      unique: true,
      partialFilterExpression: { status: "active" },
    },
  ]);
}

/** Deletes every listing. Only for development. */
export async function down(db) {
  await db.collection("listings").drop();
}
