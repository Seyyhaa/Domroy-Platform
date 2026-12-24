export async function up(db) {
  await db.createCollection("alerts", {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["user_id", "type", "area", "area_key", "known", "release", "created_at"],
        properties: {
          user_id: { bsonType: "string" },
          type: { bsonType: "string" },
          area: {
            bsonType: "object",
            required: ["kind", "id"],
            properties: { kind: { enum: ["hex", "sangkat"] }, id: { bsonType: "string" } },
          },
          area_key: { bsonType: "string" },
          known: { bsonType: "array" },
          release: { bsonType: "string" },
          busy_until: { bsonType: "date" },
          created_at: { bsonType: "date" },
        },
      },
    },
  });
  await db
    .collection("alerts")
    .createIndexes([
      { key: { user_id: 1, type: 1, area_key: 1 }, name: "one_per_area", unique: true },
    ]);
  // One document per account, with the account id as _id.
  await db.createCollection("telegram_links");
  await db.collection("telegram_links").createIndexes([
    { key: { chat_id: 1 }, name: "by_chat", sparse: true },
    { key: { code_hash: 1 }, name: "by_code", unique: true, sparse: true },
  ]);
}

/** Deletes every alert and Telegram connection. Only for development. */
export async function down(db) {
  await db.collection("alerts").drop();
  await db.collection("telegram_links").drop();
}
