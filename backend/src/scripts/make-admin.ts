import "../config/load-env-file.js";
import { readEnv } from "../config/env.js";
import { createDatabase } from "../db/client.js";

/** The only way to make an admin: npm run make-admin -- person@example.com */
const env = readEnv();
const email = process.argv[2]?.trim().toLowerCase();
if (!env.MONGODB_URI || !email) {
  throw new Error("Set MONGODB_URI, then run: npm run make-admin -- person@example.com");
}
const { client, db } = createDatabase(env.MONGODB_URI);
try {
  const result = await db.collection("user").updateOne({ email }, { $set: { role: "admin" } });
  console.log(result.matchedCount ? "This account is now an admin." : "No account has this email.");
  if (!result.matchedCount) process.exitCode = 1;
} finally {
  await client.close();
}
