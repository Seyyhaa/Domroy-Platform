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

type PerMinute = { reads: number; photos: number; changes: number };

export type VisitorLimits = {
  ipHeader: string;
  /** Requests one person may send in a minute, or one network when we don't know the person. */
  perMinute?: PerMinute;
  /** Requests of all checked people on one network together, in a minute. */
  networkPerMinute?: PerMinute;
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
 * Stops one visitor from flooding the API. People on the Wi-Fi of an event share one internet
 * address. Each browser that passed the check in person.ts has its own limit, and all of them
 * together have one that is enough for 250 people. Everyone else on that address shares one limit.
 */
export function visitorLimits(
  {
    ipHeader,
    perMinute = { reads: 600, photos: 1200, changes: 60 },
    networkPerMinute = { reads: 12_000, photos: 20_000, changes: 1000 },
  }: VisitorLimits,
  personOf: (req: Request) => string | undefined = () => undefined,
): RequestHandler[] {
  const kindOf = (req: Request): keyof PerMinute | undefined => {
    // The hosting provider and Telegram have to get through. Telegram proves itself with a secret.
    if (req.path === "/api/health" || req.path === "/api/telegram/webhook") return undefined;
    // The check itself has a limit in person.ts.
    if (req.path === "/api/person") return undefined;
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) return "changes";
    // One page of the marketplace can show a hundred photos.
    return req.path.startsWith("/api/photos/") ? "photos" : "reads";
  };
  const network = visitorKey(ipHeader);
  const message = "Too many requests. Please wait a minute and try again.";
  return (["reads", "photos", "changes"] as const).flatMap((kind) => [
    limitRequests({
      windowMs: MINUTE,
      max: networkPerMinute[kind],
      key: network,
      message,
      skip: (req) => kindOf(req) !== kind || personOf(req) === undefined,
    }),
    limitRequests({
      windowMs: MINUTE,
      max: perMinute[kind],
      key: (req) => personKey(req, personOf, network),
      message,
      skip: (req) => kindOf(req) !== kind,
    }),
  ]);
}

/** One person, or the network when we don't know the person. */
export const personKey = (
  req: Request,
  personOf: (req: Request) => string | undefined,
  network: (req: Request) => string,
) => {
  const id = personOf(req);
  return id ? `person ${id}` : network(req);
};
