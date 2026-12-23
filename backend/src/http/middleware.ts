import type { Request, RequestHandler } from "express";
import { ApiError } from "./errors.js";

/** Lets only the frontend's own addresses call the API from a browser. */
export function cors(origins: string[]): RequestHandler {
  return (req, res, next) => {
    res.vary("Origin");
    const origin = req.get("origin");
    if (origin && origins.includes(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      if (req.method === "OPTIONS") {
        res.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
        res.set("Access-Control-Allow-Headers", "Content-Type, X-Domroy-Client");
        res.set("Access-Control-Max-Age", "600");
      }
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  };
}

/** Allows `max` requests a minute from one address. Counts are kept in memory. */
export function rateLimit(max: number): RequestHandler {
  let minute = 0;
  let counts = new Map<string, number>();
  return (req, res, next) => {
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) {
      minute = now;
      counts = new Map();
    }
    const key = req.ip ?? "unknown";
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count > max) {
      res.set("Retry-After", String(60 - (Math.floor(Date.now() / 1000) % 60)));
      throw new ApiError(429, "too_many", "Too many requests. Try again in a minute");
    }
    next();
  };
}

/**
 * Domroy has no accounts yet. Each browser makes a random ID and sends it in X-Domroy-Client.
 * Whoever holds the ID can edit what it created, so the API never sends it back to anyone.
 */
export function clientId(req: Request): string | null {
  const id = req.get("x-domroy-client");
  if (id === undefined) return null;
  if (!/^[A-Za-z0-9-]{16,64}$/.test(id)) {
    throw new ApiError(
      400,
      "bad_client",
      "X-Domroy-Client must be 16 to 64 letters, digits or dashes",
    );
  }
  return id;
}

export function requireClient(req: Request): string {
  const id = clientId(req);
  if (!id) throw new ApiError(401, "no_client", "Send an X-Domroy-Client header");
  return id;
}
