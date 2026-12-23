import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { migrations } from "./migrations.js";

export type Database = DatabaseSync;

/**
 * Opens SQLite and brings its tables up to date. ":memory:" gives a private database for tests.
 * SQLite is built into Node 22.13 and later, so there is no database server or package to install.
 */
export function openDatabase(file = ":memory:"): Database {
  const sqlite = process.getBuiltinModule("node:sqlite");
  if (!sqlite)
    throw new Error("Domroy's API needs Node 22.13 or newer. Get it from https://nodejs.org");
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  migrate(db);
  return db;
}

/** Runs each migration once, in order. Returns how many ran. */
export function migrate(db: Database): number {
  const { user_version: version } = db.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  const pending = migrations.slice(version);
  pending.forEach((sql, i) => {
    transaction(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version + i + 1}`);
    });
  });
  return pending.length;
}

export function transaction<T>(db: Database, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
