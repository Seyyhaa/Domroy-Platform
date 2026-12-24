const text = { bsonType: "string" };
const details = {
  title: { ...text, maxLength: 100 },
  description: { ...text, maxLength: 1000 },
  features: { bsonType: "array", maxItems: 12, items: { ...text, maxLength: 40 } },
  photo_ids: { bsonType: "array", maxItems: 4, items: { bsonType: "objectId" } },
};

async function setProperties(db, change) {
  const [info] = await db.listCollections({ name: "listings" }).toArray();
  const { validator } = info.options;
  const schema = validator.$jsonSchema;
  schema.properties = change(schema.properties);
  await db.command({ collMod: "listings", validator });
}

/** Listings get a title, a description, features and photos. All four are optional. */
export async function up(db) {
  await setProperties(db, (properties) => ({ ...properties, ...details }));
  await db.createCollection("listing_photos", {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        additionalProperties: false,
        required: ["_id", "listing_id", "data"],
        properties: {
          _id: { bsonType: "objectId" },
          listing_id: { bsonType: "objectId" },
          data: { bsonType: "binData" },
        },
      },
    },
  });
  await db.collection("listing_photos").createIndex({ listing_id: 1 }, { name: "by_listing" });
}

/** Removes the four fields and every photo. Only for development. */
export async function down(db) {
  await db
    .collection("listings")
    .updateMany({}, { $unset: { title: "", description: "", features: "", photo_ids: "" } });
  await setProperties(db, (properties) =>
    Object.fromEntries(Object.entries(properties).filter(([key]) => !(key in details))),
  );
  await db.collection("listing_photos").drop();
}
