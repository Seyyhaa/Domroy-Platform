import { existsSync } from "node:fs";
import process from "node:process";

if (existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI before running a migration.");

export default {
  mongodb: { url: process.env.MONGODB_URI, options: {} },
  migrationsDir: "migrations",
  changelogCollectionName: "migrations",
  lockCollectionName: "migrations_lock",
  lockTtl: 0,
  migrationFileExtension: ".js",
  useFileHash: false,
  moduleSystem: "esm",
};
