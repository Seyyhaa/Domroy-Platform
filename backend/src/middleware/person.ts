import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler } from "express";
import { z } from "zod";
import { HttpError, parse } from "./errors.js";
import { limitRequests, visitorKey } from "./limits.js";
import { sameOrigin } from "./origin.js";

const COOKIE = "domroy_person";
const HOURS = 12;
const CHECK_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type PersonOptions = {
  /** Signs the cookie, so nobody can make one themselves. */
  secret: string;
  siteUrl: string;
  ipHeader: string;
  /** Cloudflare Turnstile. Without it, any browser on our own website gets the cookie. */
  turnstile?: { siteKey: string; secretKey: string };
  /** How many browsers on one network may be checked in an hour. */
  checksPerHour?: number;
  /** Only for tests. */
  fetch?: typeof fetch;
};

export type PersonCheck = ReturnType<typeof personCheck>;

/**
 * Checks once that a browser belongs to a person, and gives it a signed cookie. People on one
 * Wi-Fi share an internet address, so the cookie is also what tells them apart for the limits.
 */
export function personCheck(options: PersonOptions) {
  const { secret, siteUrl, ipHeader, turnstile, checksPerHour = 1000 } = options;
  const ask = options.fetch ?? fetch;
  const sign = (text: string) =>
    createHmac("sha256", secret).update(`person.${text}`).digest("base64url");

  /** What a real cookie says, when it has not expired. The id says nothing about who the person is. */
  const passOf = (req: Request): { id: string; until: number } | undefined => {
    const cookies = (req.headers.cookie ?? "").split(";").map((c) => c.trim());
    const value = cookies.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const [id, until, signature] = value?.split(".") ?? [];
    if (!id || !until || !signature) return undefined;
    const given = Buffer.from(signature);
    const right = Buffer.from(sign(`${id}.${until}`));
    if (given.length !== right.length || !timingSafeEqual(given, right)) return undefined;
    return Number(until) > Date.now() ? { id, until: Number(until) } : undefined;
  };
  const idOf = (req: Request) => passOf(req)?.id;

  const isPerson = async (token: string | undefined): Promise<boolean> => {
    if (!turnstile) return true;
    if (!token) return false;
    try {
      const res = await ask(CHECK_URL, {
        method: "POST",
        body: new URLSearchParams({ secret: turnstile.secretKey, response: token }),
        signal: AbortSignal.timeout(6000),
      });
      const answer = z
        .object({ success: z.boolean(), "error-codes": z.array(z.string()).default([]) })
        .parse(await res.json());
      const ours = answer["error-codes"].filter((code) =>
        ["missing-input-secret", "invalid-input-secret", "internal-error"].includes(code),
      );
      if (!ours.length) return answer.success;
      throw new Error(ours.join(", "));
    } catch (error) {
      // A visitor can't cause this. A wrong key or a problem at Cloudflare must not close the site.
      console.error(JSON.stringify({ level: "error", turnstile: String(error) }));
      return true;
    }
  };

  const router = Router();
  router.get("/person", (req, res) => {
    res.set("Cache-Control", "no-store");
    const pass = passOf(req);
    const hours = pass ? (pass.until - Date.now()) / (60 * 60_000) : 0;
    res.json({ person: pass !== undefined, hours, site_key: turnstile?.siteKey ?? null });
  });
  router.post(
    "/person",
    sameOrigin(siteUrl),
    limitRequests({
      windowMs: 60 * 60_000,
      max: checksPerHour,
      key: visitorKey(ipHeader),
      message: "Too many requests. Please try again later.",
    }),
    async (req, res) => {
      const { token } = parse(z.strictObject({ token: z.string().max(2048).optional() }), req.body);
      if (!(await isPerson(token))) {
        throw new HttpError(403, "need_person", "We could not check that you are a person.");
      }
      const maxAge = HOURS * 60 * 60_000;
      const pass = `${randomBytes(12).toString("base64url")}.${Date.now() + maxAge}`;
      res.cookie(COOKIE, `${pass}.${sign(pass)}`, {
        httpOnly: true,
        sameSite: "lax",
        secure: siteUrl.startsWith("https://"),
        path: "/api",
        maxAge,
      });
      res.set("Cache-Control", "no-store");
      res.json({ person: true, hours: HOURS });
    },
  );

  /** Bots can still read the open data. Everything that changes, costs or shows a contact needs a person. */
  const guard: RequestHandler = (req, _res, next) => {
    const reads = ["GET", "HEAD", "OPTIONS"].includes(req.method);
    const contact = /^\/api\/listings\/[^/]+\/contact\/?$/i.test(req.path);
    // Telegram proves itself with a secret.
    const open = req.path === "/api/person" || req.path === "/api/telegram/webhook";
    if ((!reads || contact) && !open && idOf(req) === undefined) {
      throw new HttpError(403, "need_person", "Please reload the page and try again.");
    }
    next();
  };

  return { idOf, router, guard };
}
