import type { Request, RequestHandler } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { HttpError } from "./errors.js";

const MINUTE = 60_000;

/** Tells visitors apart by the address in the header from the settings, not by Express. */
export const visitorKey = (ipHeader: string) => (req: Request) => {
  const address = req.get(ipHeader)?.split(",")[0]?.trim().slice(0, 64) || req.ip;
  return address ? ipKeyGenerator(address) : "unknown";
};

type Limit = {
  windowMs: number;
  max: number;
  key: (req: Request) => string;
  message: string;
  skip?: (req: Request) => boolean;
};

/** Answers 429 when one key sends more than `max` requests in the window. */
export function limitRequests({ windowMs, max, key, message, skip }: Limit): RequestHandler {
  return rateLimit({
    windowMs,
    limit: max,
    keyGenerator: key,
    skip,
    handler: () => {
      throw new HttpError(429, "too_many", message);
    },
    standardHeaders: false,
    legacyHeaders: false,
    // The visitor's address comes from the header in the settings, not from Express.
    validate: { xForwardedForHeader: false, trustProxy: false, forwardedHeader: false },
  });
}

export type VisitorLimits = {
  ipHeader: string;
  /** Requests one visitor may send in a minute. */
  perMinute?: { reads: number; photos: number; changes: number };
  /** Owners' phone numbers and emails that one visitor may open. */
  contacts?: { hour: number; day: number };
};

/** Far above what someone looking for a property opens, and far too few to copy them all. */
export function contactLimits({
  ipHeader,
  contacts = { hour: 30, day: 100 },
}: VisitorLimits): RequestHandler[] {
  const limit = (hours: number, max: number) =>
    limitRequests({
      windowMs: hours * 60 * MINUTE,
      max,
      key: visitorKey(ipHeader),
      message: "You opened a lot of contacts. Please try again later.",
    });
  return [limit(1, contacts.hour), limit(24, contacts.day)];
}

/**
 * Stops one visitor from flooding the API. People who share a network, such as the Wi-Fi of an
 * event, count as one visitor. The map needs about 20 reads to open and Compare about 40, so
 * these numbers let about 100 people on one Wi-Fi start in the same minute.
 */
export function visitorLimits({
  ipHeader,
  perMinute = { reads: 4000, photos: 6000, changes: 300 },
}: VisitorLimits): RequestHandler[] {
  const kindOf = (req: Request): keyof typeof perMinute | undefined => {
    // The hosting provider and Telegram have to get through. Telegram proves itself with a secret.
    if (req.path === "/api/health" || req.path === "/api/telegram/webhook") return undefined;
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) return "changes";
    // One page of the marketplace can show a hundred photos.
    return req.path.startsWith("/api/photos/") ? "photos" : "reads";
  };
  return (["reads", "photos", "changes"] as const).map((kind) =>
    limitRequests({
      windowMs: MINUTE,
      max: perMinute[kind],
      key: visitorKey(ipHeader),
      message: "Too many requests. Please wait a minute and try again.",
      skip: (req) => kindOf(req) !== kind,
    }),
  );
}
