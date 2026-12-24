import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { HttpError } from "./errors.js";

/** The visitor's address, from the header that the hosting provider sets. */
export const visitorFrom = (ipHeader: string) => (req: Request) => {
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
export const limitRequests = ({ windowMs, max, key, message, skip = () => false }: Limit) =>
  rateLimit({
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
