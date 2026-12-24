import { MongoClient } from "mongodb";

/**
 * Prepares the connection. The driver connects on first use, so the map and
 * scores keep working while the database is unreachable.
 */
export function createDatabase(uri: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  return { client, db: client.db() };
}
