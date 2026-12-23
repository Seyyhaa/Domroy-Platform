import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll } from "vitest";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db/open.js";
import { seed } from "../src/db/seed.js";

export const ORIGIN = "http://localhost:5173";
export const ALICE = "alice-0000-0000-0000";
export const BOB = "bob-000000-0000-0000";

interface Reply<T> {
  status: number;
  body: T;
  headers: Headers;
}

/** Starts the real app on a free port with a fresh, seeded database. */
export function useApi() {
  let server: Server;
  let base = "";
  const uploads = mkdtempSync(join(tmpdir(), "domroy-test-"));

  beforeAll(async () => {
    const db = openDatabase();
    seed(db);
    server = createApp({ db, uploadsDir: uploads, corsOrigins: [ORIGIN] }).listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
    rmSync(uploads, { recursive: true, force: true });
  });

  return async function call<T = Record<string, unknown>>(
    method: string,
    path: string,
    {
      client,
      body,
      headers,
    }: { client?: string; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<Reply<T>> {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(client && { "X-Domroy-Client": client }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...headers,
      },
      ...(body !== undefined && { body: typeof body === "string" ? body : JSON.stringify(body) }),
    });
    const text = await res.text();
    const json = res.headers.get("content-type")?.includes("json");
    return {
      status: res.status,
      body: (json ? JSON.parse(text) : text) as T,
      headers: res.headers,
    };
  };
}

export interface ErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}
