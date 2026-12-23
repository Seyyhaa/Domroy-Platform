import { existsSync } from "node:fs";

/** Reads backend/.env when it exists. Values already set in the environment win. */
export function loadEnv(): void {
  if (existsSync(".env")) process.loadEnvFile(".env");
}

export interface Config {
  port: number;
  databaseFile: string;
  uploadsDir: string;
  corsOrigins: string[];
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a number from 1 to 65535, not "${env.PORT}"`);
  }
  return {
    port,
    databaseFile: env.DATABASE_FILE ?? "storage/domroy.db",
    uploadsDir: env.UPLOADS_DIR ?? "storage/uploads",
    corsOrigins: (env.CORS_ORIGIN ?? "http://localhost:5173")
      .split(",")
      .map((origin) => origin.trim().replace(/\/$/, ""))
      .filter(Boolean),
  };
}
