import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { promisify } from "node:util";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createDatabase } from "../../src/db/client.js";

/**
 * A fresh database with the real migrations. Uses TEST_MONGODB_URI when it is set
 * (a replica set with no database name), and otherwise downloads and starts MongoDB.
 */
export async function testDatabase() {
  const server = process.env.TEST_MONGODB_URI
    ? undefined
    : await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = new URL(process.env.TEST_MONGODB_URI ?? server?.getUri() ?? "");
  uri.pathname = `/domroy_test_${randomUUID().slice(0, 8)}`;

  const cwd = path.resolve(import.meta.dirname, "../..");
  const env = { ...process.env, MONGODB_URI: uri.href };
  // Not execFileSync: this process also reads MongoDB's log. If it stops reading,
  // the log fills up, MongoDB waits, and the migration never ends.
  await promisify(execFile)("npx", ["migrate-mongo", "up"], { cwd, env, timeout: 60_000 });

  const { client, db } = createDatabase(uri.href);
  return {
    uri: uri.href,
    client,
    db,
    async stop() {
      await db.dropDatabase();
      await client.close();
      await server?.stop();
    },
  };
}
