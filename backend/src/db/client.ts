import { setTimeout as wait } from "node:timers/promises";
import { MongoClient } from "mongodb";

/**
 * Prepares the connection without waiting for it, so the map and scores keep
 * working while the database is unreachable. Call keepConnecting to connect.
 */
export function createDatabase(uri: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  return { client, db: client.db() };
}

/**
 * Tries until the first connection works. The driver reconnects by itself after
 * that, but when the very first try fails it stays closed until connect() is called again.
 */
export async function keepConnecting(client: MongoClient, pauseMs = 5000) {
  for (;;) {
    try {
      await client.connect();
      return;
    } catch (error) {
      console.error(`The database can't be reached: ${(error as Error).name}. Trying again.`);
      await wait(pauseMs);
    }
  }
}
