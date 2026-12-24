import type { RequestHandler } from "express";
import { HttpError } from "./errors.js";

/** Refuses changes that another website's page tries to make with a visitor's cookie. */
export function sameOrigin(siteUrl: string): RequestHandler {
  const allowed = new URL(siteUrl).origin;
  return (req, _res, next) => {
    const safe = req.method === "GET" || req.method === "HEAD";
    const { origin } = req.headers;
    if (!safe && origin !== undefined && origin !== allowed) {
      throw new HttpError(403, "wrong_origin", "This request came from another website.");
    }
    next();
  };
}
