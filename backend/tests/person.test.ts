import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readEnv } from "../src/config/env.js";
import { personCheck, type PersonOptions } from "../src/middleware/person.js";
import type { VisitorLimits } from "../src/middleware/limits.js";
import { openData } from "./helpers/data.js";

const siteUrl = "https://domroy.example";
const ip = "203.0.113.7";
const turnstile = { siteKey: "site-key", secretKey: "secret-key" };

/** Answers like Cloudflare: only the token "good" is a person. */
const cloudflare = vi.fn<typeof fetch>((_url, init) => {
  const success = (init?.body as URLSearchParams).get("response") === "good";
  return Promise.resolve(Response.json({ success, "error-codes": [] }));
});

const build = (options: Partial<PersonOptions> = {}, limits: Partial<VisitorLimits> = {}) =>
  createApp({
    data: openData,
    limits: { ipHeader: "x-forwarded-for", ...limits },
    person: personCheck({
      secret: "s".repeat(32),
      siteUrl,
      ipHeader: "x-forwarded-for",
      turnstile,
      fetch: cloudflare,
      ...options,
    }),
  });
type App = ReturnType<typeof build>;

const check = (app: App, body: object = { token: "good" }) =>
  request(app).post("/api/person").set({ Origin: siteUrl, "X-Forwarded-For": ip }).send(body);
const cookieOf = async (app: App) =>
  String((await check(app)).headers["set-cookie"]).split(";")[0] ?? "";
const signIn = (app: App, cookie = "") =>
  request(app)
    .post("/api/auth/sign-in/email")
    .set({ Origin: siteUrl, "X-Forwarded-For": ip, Cookie: cookie })
    .send({});

afterEach(() => {
  vi.useRealTimers();
  cloudflare.mockClear();
});

describe("the check for people", () => {
  it("keeps bots out of accounts, listings, contacts and Thida, but not out of the map", async () => {
    const app = build();
    const send = (method: "get" | "post" | "patch" | "delete" | "put", path: string) =>
      request(app)[method](path).set("X-Forwarded-For", ip).send();
    const refused = await Promise.all([
      send("post", "/api/auth/sign-in/email"),
      send("post", "/api/auth/sign-up/email"),
      send("post", "/api/thida"),
      send("post", "/api/listings"),
      send("patch", "/api/me/role"),
      send("put", "/api/listings/64b000000000000000000001/photos"),
      send("delete", "/api/alerts/1"),
      send("get", "/api/listings/64b000000000000000000001/contact"),
      send("get", "/API/Listings/64b000000000000000000001/Contact/"),
    ]);
    for (const res of refused) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("need_person");
    }
    expect((await send("get", "/api/sangkats")).status).toBe(200);
    expect((await send("get", "/api/health")).status).toBe(200);
    // Without a database this answers 503 or 404, but it is never refused.
    expect((await send("post", "/api/telegram/webhook")).status).not.toBe(403);
  });

  it("lets a person in with a cookie that scripts can't read", async () => {
    const app = build();
    const res = await check(app);
    expect(res.status).toBe(200);
    expect(String(res.headers["set-cookie"])).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    // No database in this test, so 503 means that the request got through.
    expect((await signIn(app, await cookieOf(app))).status).toBe(503);
  });

  it("refuses a missing or wrong answer, and a request from another website", async () => {
    const app = build();
    expect((await check(app, {})).status).toBe(403);
    expect(cloudflare).not.toHaveBeenCalled();
    expect((await check(app, { token: "bad" })).status).toBe(403);
    const other = await check(app).set("Origin", "https://other.example");
    expect(other.body.error.code).toBe("wrong_origin");
  });

  it("refuses a cookie that was changed, made with another secret, or is too old", async () => {
    const app = build();
    const cookie = await cookieOf(app);
    const [id, until, signature] = cookie.split(".");
    const later = [id, String(Number(until) + 1), signature].join(".");
    const foreign = await cookieOf(build({ secret: "x".repeat(32) }));
    for (const bad of [later, foreign, `${cookie}x`, "domroy_person=", "domroy_person=a.b.c"]) {
      expect((await signIn(app, bad)).status).toBe(403);
    }
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 12 * 60 * 60_000 + 1000 });
    expect((await signIn(app, cookie)).status).toBe(403);
  });

  it("stays open when our key is wrong or Cloudflare doesn't answer", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const wrongKey = () =>
      Promise.resolve(Response.json({ success: false, "error-codes": ["invalid-input-secret"] }));
    const down = () => Promise.reject(new Error("offline"));
    expect((await check(build({ fetch: wrongKey }))).status).toBe(200);
    expect((await check(build({ fetch: down }))).status).toBe(200);
    expect(quiet).toHaveBeenCalledTimes(2);
    quiet.mockRestore();
  });

  it("limits how many browsers one network can check in an hour", async () => {
    const app = build({ checksPerHour: 2 });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await check(app)).status);
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("needs both keys in the settings", () => {
    expect(() => readEnv({ TURNSTILE_SITE_KEY: "a" })).toThrow(/TURNSTILE_SECRET_KEY/);
  });
});

describe("limits on one Wi-Fi", () => {
  const perMinute = { reads: 3, photos: 5, changes: 2 };
  const read = (app: App, cookie = "") =>
    request(app).get("/api/thida").set({ "X-Forwarded-For": ip, Cookie: cookie });

  it("give each person their own, and one for everyone together", async () => {
    const app = build({}, { perMinute, networkPerMinute: { reads: 5, photos: 5, changes: 5 } });
    const [a, b] = [await cookieOf(app), await cookieOf(app)];
    const statuses = [];
    for (const cookie of [a, a, a, a, b, b]) statuses.push((await read(app, cookie)).status);
    // The fourth is too many for the first person, and the sixth for the Wi-Fi.
    expect(statuses).toEqual([200, 200, 200, 429, 200, 429]);
    // Browsers that were not checked don't use up what the people have, and the other way round.
    expect((await read(app)).status).toBe(200);
  });

  it("are enough for 250 people who open the map in the same minute", async () => {
    const app = build();
    const server = app.listen(0);
    const seen = new Set<number>();
    try {
      const person = async () => {
        const res = await check(server as unknown as App);
        const cookie = String(res.headers["set-cookie"]).split(";")[0] ?? "";
        const visit = Array.from({ length: 21 }, () => read(server as unknown as App, cookie));
        for (const answer of await Promise.all(visit)) seen.add(answer.status);
      };
      for (let i = 0; i < 25; i++) await Promise.all(Array.from({ length: 10 }, person));
    } finally {
      server.close();
    }
    expect([...seen]).toEqual([200]);
  }, 60_000);
});
