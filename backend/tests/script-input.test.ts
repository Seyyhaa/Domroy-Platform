import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { cleanText, hasCode, isContact } from "../src/middleware/plain-text.js";
import { createAuth } from "../src/modules/auth/auth.js";
import { openData } from "./helpers/data.js";
import { testDatabase } from "./helpers/database.js";

const siteUrl = "http://localhost:5173";
const password = "a long test sentence";
const secret = "test-secret-that-is-longer-than-32-characters";
const shop = {
  transaction_type: "rent",
  property_type: "shop_house",
  price_usd: 450,
  size_m2: 80,
  contact: "Dara | 012 000 000",
  lat: 11.6491,
  lon: 104.896271,
};
const attacks = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "<svg/onload=alert(1)>",
  "</title><SCRIPT>alert(1)</SCRIPT>",
  "<!--><script>alert(1)</script>",
  "javascript:alert(1)",
  "JavaScript :alert(1)",
  "data:text/html,hello",
  // A hidden character inside the tag is taken out before the check.
  "<\u0000script>alert(1)</script>",
  "<\u202escript>alert(1)</script>",
];

let database: Awaited<ReturnType<typeof testDatabase>>;
let app: ReturnType<typeof createApp>;
let people = 0;
const build = (changesPerMinute: number) => {
  const { client, db } = database;
  const auth = createAuth({ client, db, secret, baseURL: siteUrl, rateLimit: false });
  return createApp({ data: openData, accounts: { auth, db, siteUrl, changesPerMinute } });
};
beforeAll(async () => {
  database = await testDatabase();
  app = build(10_000);
}, 120_000);
afterAll(() => database.stop());
beforeEach(async () => {
  await database.db.collection("listings").deleteMany({});
});

const agent = () => request.agent(app).set("Origin", siteUrl);
const signUp = (client: ReturnType<typeof agent>, extra: object = {}) =>
  client
    .post("/api/auth/sign-up/email")
    .send({ name: "Test", email: `script${++people}@example.com`, password, ...extra });
async function landlord() {
  const client = agent();
  expect((await signUp(client)).status).toBe(200);
  expect((await client.patch("/api/me/role").send({ role: "landlord" })).status).toBe(200);
  return client;
}

describe("the rule for code in text", () => {
  it.each(attacks)("finds %j", (text) => expect(hasCode(cleanText(text))).toBe(true));
  it.each([
    "Shop < 100 m² & near the market",
    "I <3 this street",
    'The "corner" shop, it\'s new',
    "Rent: $450 > last year",
    "Java coffee and scripts",
    "ផ្ទះអាជីវកម្ម\u200bនៅជិតផ្សារ",
  ])("leaves %j alone", (text) => {
    expect(hasCode(text)).toBe(false);
    expect(cleanText(text)).toBe(text);
  });
  it("takes a phone number or an email as a contact, and nothing else", () => {
    for (const ok of [
      "012 345 678",
      "+855 12-345-678",
      "Dara | a.b+c@mail.com.kh",
      "សុខា | 0123456",
    ])
      expect(isContact(ok)).toBe(true);
    for (const bad of [
      "a@b.co?bcc=all@example.com",
      "https://evil.example/a@b.co",
      "Dara | call me",
      "a@b.co&body=hi",
    ])
      expect(isContact(bad)).toBe(false);
  });
});

describe("listings", () => {
  it.each(attacks)("refuse %j in every text field", async (attack) => {
    const ana = await landlord();
    const fields = [
      { title: attack },
      { description: attack },
      { features: ["Parking", attack] },
      { contact: `${attack} | 012 000 000` },
    ];
    const { id } = (await ana.post("/api/listings").send(shop)).body.listing;
    for (const field of fields) {
      const added = await ana.post("/api/listings").send({ ...shop, price_usd: 1, ...field });
      expect([added.status, added.body.error?.code]).toEqual([400, "invalid_input"]);
      expect((await ana.patch(`/api/listings/${id}`).send(field)).status).toBe(400);
    }
    expect(await database.db.collection("listings").countDocuments({})).toBe(1);
  });

  it("keep normal text exactly, without hidden characters", async () => {
    const ana = await landlord();
    const text = { title: "Shop & café < 100 m²", description: "Line 1\nLine 2 \u202e" };
    const res = await ana.post("/api/listings").send({ ...shop, ...text });
    expect(res.body.listing).toMatchObject({ title: text.title, description: "Line 1\nLine 2" });
  });

  it("refuse a script that is dressed up as a photo", async () => {
    const ana = await landlord();
    const { id } = (await ana.post("/api/listings").send(shop)).body.listing;
    const photo = (inside: string) =>
      Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(inside)]).toString("base64");
    const url = `/api/listings/${id}/photos`;
    const bad = await ana.put(url).send({ photos: [photo("/*<ScRipt>alert(1)</script>")] });
    expect(bad.body.error.code).toBe("bad_photo");
    const good = await ana.put(url).send({ photos: [photo("a normal photo")] });
    const shown = await ana.get(good.body.listing.photos[0]);
    expect(shown.type).toBe("image/jpeg");
    expect(shown.headers["x-content-type-options"]).toBe("nosniff");
    expect(shown.headers["content-security-policy"]).toContain("default-src 'none'");
  });
});

describe("accounts", () => {
  it.each(attacks)("refuse %j as a name", async (name) => {
    const client = agent();
    expect((await signUp(client, { name })).status).toBe(400);
    expect((await signUp(client)).status).toBe(200);
    const change = await client.post("/api/auth/update-user").send({ name });
    expect([change.status, change.body.code]).toEqual([400, "INVALID_NAME"]);
    expect((await client.get("/api/me")).body.user.name).toBe("Test");
  });

  it("refuse a very long or empty name, and never keep a picture address", async () => {
    const client = agent();
    expect((await signUp(client, { name: "a".repeat(81) })).status).toBe(400);
    const image = "javascript:alert(1)";
    expect((await signUp(client, { image })).status).toBe(400);
    expect((await signUp(client)).status).toBe(200);
    const change = (body: object) => client.post("/api/auth/update-user").send(body);
    expect((await change({ name: " " })).status).toBe(400);
    expect((await change({ name: "Sok", image })).status).toBe(400);
    expect((await change({ name: " Sok\u202e " })).status).toBe(200);
    expect((await client.get("/api/me")).body.user.name).toBe("Sok");
  });

  it("refuse a very large request", async () => {
    expect((await signUp(agent(), { name: "a".repeat(30_000) })).status).toBe(413);
    const form = agent().post("/api/auth/sign-up/email").type("form");
    expect((await form.send({ name: "a".repeat(30_000) })).status).toBe(413);
  });
});

describe("database commands in the input", () => {
  it("never sign anyone in", async () => {
    await signUp(agent());
    for (const body of [
      { email: { $ne: null }, password: { $ne: null } },
      { email: { $gt: "" }, password },
      { email: `script${people}@example.com`, password: { $ne: "" } },
    ]) {
      const res = await agent().post("/api/auth/sign-in/email").send(body);
      expect(res.status).toBe(400);
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("are refused in searches, ids and changes", async () => {
    const ana = await landlord();
    for (const query of [
      "h3_id[$ne]=x",
      "transaction_type[$ne]=rent",
      "max_price[$gt]=0",
      "$where=1",
    ])
      expect((await agent().get(`/api/listings?${query}`)).status).toBe(400);
    expect((await agent().get("/api/listings/[$ne]")).status).toBe(404);
    const { id } = (await ana.post("/api/listings").send(shop)).body.listing;
    for (const change of [
      { title: { $ne: "" } },
      { $set: { is_demo: true } },
      { price_usd: { $gt: 0 } },
    ])
      expect((await ana.patch(`/api/listings/${id}`).send(change)).status).toBe(400);
    expect((await ana.patch("/api/me/role").send({ role: { $ne: "user" } })).status).toBe(400);
  });
});

it("limits how many changes one visitor can make in a minute", async () => {
  const limited = build(3);
  const change = (ip: string) =>
    request(limited).delete("/api/listings/none").set({ Origin: siteUrl, "X-Forwarded-For": ip });
  const answers = [];
  for (let i = 0; i < 4; i++) answers.push((await change("203.0.113.7")).status);
  expect(answers).toEqual([401, 401, 401, 429]);
  expect((await change("203.0.113.8")).status).toBe(401);
  expect((await request(limited).get("/api/listings")).status).toBe(200);
});
