import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readEnv } from "../src/config/env.js";
import { createAuth } from "../src/modules/auth/auth.js";
import { createMailer, HOURLY_LIMIT, type Mail } from "../src/modules/mail/mailer.js";
import { openData } from "./helpers/data.js";
import { testDatabase } from "./helpers/database.js";

const siteUrl = "http://localhost:5173";
const password = "a long test sentence";
const newPassword = "another long sentence";
const secret = "test-secret-that-is-longer-than-32-characters";
const shop = {
  transaction_type: "rent",
  property_type: "shop_house",
  price_usd: 450,
  size_m2: 80,
  contact: "012 345 678",
  lat: 11.6491,
  lon: 104.896271,
};

let database: Awaited<ReturnType<typeof testDatabase>>;
let inbox: Mail[] = [];
let people = 0;

const build = (withEmail: boolean) => {
  const { client, db } = database;
  const mailer = withEmail ? createMailer(async (mail) => inbox.push(mail)) : undefined;
  const auth = createAuth({ client, db, secret, baseURL: siteUrl, rateLimit: false, mailer });
  return createApp({ data: openData, accounts: { auth, db, siteUrl, sendsEmail: withEmail } });
};
let app: ReturnType<typeof build>;

beforeAll(async () => {
  database = await testDatabase();
  app = build(true);
}, 120_000);
afterAll(() => database.stop());
beforeEach(() => {
  inbox = [];
});

const agent = (on = app) => request.agent(on).set("Origin", siteUrl);
async function landlord(on = app) {
  const client = agent(on);
  const email = `mail${++people}@example.com`;
  const body = { name: "Buy at evil.example", email, password };
  expect((await client.post("/api/auth/sign-up/email").send(body)).status).toBe(200);
  expect((await client.patch("/api/me/role").send({ role: "landlord" })).status).toBe(200);
  return Object.assign(client, { email });
}
const tokenIn = (mail: Mail | undefined, page: string) => {
  const found = mail?.text.match(new RegExp(`${siteUrl}/${page}#(\\S+)`))?.[1];
  if (!found) throw new Error("There is no link in this email.");
  return decodeURIComponent(found);
};
const signIn = (email: string, word: string) =>
  agent().post("/api/auth/sign-in/email").send({ email, password: word });
const askReset = (email: string) =>
  agent().post("/api/auth/request-password-reset").send({ email });
const reset = (token: string, word = newPassword) =>
  agent().post("/api/auth/reset-password").send({ token, newPassword: word });

describe("confirming an email address", () => {
  it("is needed before the first listing, and the link in the email does it", async () => {
    const ana = await landlord();
    expect(inbox.map((m) => m.to)).toEqual([ana.email]);
    expect(inbox[0]?.text).not.toContain("evil");
    expect((await ana.get("/api/me")).body).toMatchObject({
      user: { email_confirmed: false },
      sends_email: true,
    });
    const refused = await ana.post("/api/listings").send(shop);
    expect([refused.status, refused.body.error.code]).toEqual([403, "confirm_email"]);

    const token = tokenIn(inbox[0], "confirm-email");
    // The link may be opened in another browser, where nobody is signed in.
    const other = agent();
    expect((await other.get("/api/auth/verify-email").query({ token })).status).toBe(200);
    expect((await other.get("/api/me")).body.user).toBeNull();
    expect((await ana.get("/api/me")).body.user.email_confirmed).toBe(true);
    expect((await ana.post("/api/listings").send(shop)).status).toBe(201);
  });

  it("refuses an invented link and can send a new one", async () => {
    const ana = await landlord();
    const bad = await ana.get("/api/auth/verify-email").query({ token: "invented" });
    expect(bad.status).toBe(401);
    await ana.post("/api/auth/send-verification-email").send({ email: ana.email });
    expect(inbox).toHaveLength(2);
    expect((await ana.get("/api/me")).body.user.email_confirmed).toBe(false);
  });

  it("can't be claimed at sign-up or in a profile update", async () => {
    const ana = await landlord();
    await ana.post("/api/auth/update-user").send({ name: "Ana", emailVerified: true });
    expect((await ana.get("/api/me")).body.user.email_confirmed).toBe(false);
    const email = `mail${++people}@example.com`;
    const body = { name: "Test", email, password, emailVerified: true };
    const bob = agent();
    await bob.post("/api/auth/sign-up/email").send(body);
    expect((await bob.get("/api/me")).body.user?.email_confirmed ?? false).toBe(false);
  });
});

describe("a new password", () => {
  it("works once, replaces the old one and signs out every browser", async () => {
    const ana = await landlord();
    inbox = [];
    expect((await askReset(ana.email)).status).toBe(200);
    const token = tokenIn(inbox[0], "reset-password");
    expect((await reset(token, "too short")).status).toBe(400);
    expect((await reset(token)).status).toBe(200);

    expect((await ana.get("/api/me")).body.user).toBeNull();
    expect((await signIn(ana.email, password)).status).toBe(401);
    expect((await signIn(ana.email, newPassword)).status).toBe(200);
    expect((await reset(token, "a third long sentence")).status).toBe(400);
    expect((await signIn(ana.email, newPassword)).status).toBe(200);
  });

  it("does not tell strangers who has an account", async () => {
    const ana = await landlord();
    inbox = [];
    const [known, unknown] = [await askReset(ana.email), await askReset("nobody@example.com")];
    expect([unknown.status, unknown.body]).toEqual([known.status, known.body]);
    expect(inbox.map((m) => m.to)).toEqual([ana.email]);
  });

  it("stops after an hour", async () => {
    const ana = await landlord();
    inbox = [];
    await askReset(ana.email);
    const token = tokenIn(inbox[0], "reset-password");
    const { modifiedCount } = await database.db
      .collection("verification")
      .updateOne(
        { identifier: `reset-password:${token}` },
        { $set: { expiresAt: new Date(Date.now() - 1000) } },
      );
    expect(modifiedCount).toBe(1);
    expect((await reset(token)).status).toBe(400);
  });

  it("leaves no link behind when the account is deleted", async () => {
    const ana = await landlord();
    await askReset(ana.email);
    const id = (await ana.get("/api/me")).body.user.id;
    const left = () => database.db.collection("verification").countDocuments({ value: id });
    expect(await left()).toBe(1);
    expect((await ana.post("/api/auth/delete-user").send({ password })).status).toBe(200);
    expect(await left()).toBe(0);
  });
});

describe("sending", () => {
  it("never fills someone's inbox", () => {
    const got: string[] = [];
    const mailer = createMailer(async (mail) => got.push(mail.to));
    for (let i = 0; i < 20; i++) mailer.send({ to: "Ana@example.com", subject: "", text: "" });
    mailer.send({ to: "ana@example.com", subject: "", text: "" });
    mailer.send({ to: "bob@example.com", subject: "", text: "" });
    expect(got.filter((to) => to.startsWith("Ana"))).toHaveLength(HOURLY_LIMIT);
    expect(got.at(-1)).toBe("bob@example.com");
    expect(got).toHaveLength(HOURLY_LIMIT + 1);
  });

  it("doesn't break or write the address in the log when the email service is down", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = Object.assign(new Error("can't reach ana@example.com"), { code: "ETIMEDOUT" });
    createMailer(() => Promise.reject(down)).send({ to: "ana@example.com", subject: "", text: "" });
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
    expect(String(log.mock.calls)).toContain("ETIMEDOUT");
    expect(String(log.mock.calls)).not.toContain("ana@");
    log.mockRestore();
  });

  it("is off without settings, and accounts work as before", async () => {
    const without = build(false);
    const ana = await landlord(without);
    expect(inbox).toEqual([]);
    expect((await ana.get("/api/me")).body.sends_email).toBe(false);
    expect((await ana.post("/api/listings").send(shop)).status).toBe(201);
    const answer = await ana.post("/api/auth/request-password-reset").send({ email: ana.email });
    expect(answer.status).toBe(400);
  });

  it("checks the settings", () => {
    expect(readEnv({ EMAIL_USER: "", EMAIL_PORT: "" })).toMatchObject({
      EMAIL_HOST: "smtp.gmail.com",
      EMAIL_PORT: 465,
    });
    expect(() => readEnv({ EMAIL_USER: "a@example.com" })).toThrow("EMAIL_PASSWORD");
    expect(() => readEnv({ EMAIL_USER: "apikey", EMAIL_PASSWORD: "x" })).toThrow("EMAIL_FROM");
  });
});
