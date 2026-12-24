import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createAuth } from "../src/modules/auth/auth.js";
import { openData } from "./helpers/data.js";
import { testDatabase } from "./helpers/database.js";

const siteUrl = "http://localhost:5173";
const password = "a long test sentence";
const secret = "test-secret-that-is-longer-than-32-characters";
const phone = "012 345 678";
const shop = {
  transaction_type: "rent",
  property_type: "shop_house",
  price_usd: 450,
  size_m2: 80,
  contact: phone,
  lat: 11.6491,
  lon: 104.896271,
};
const photo = Buffer.from([0xff, 0xd8, 0xff, ...Array<number>(40).fill(1)]).toString("base64");

let database: Awaited<ReturnType<typeof testDatabase>>;
let app: ReturnType<typeof createApp>;
let people = 0;

beforeAll(async () => {
  database = await testDatabase();
  const { client, db } = database;
  const auth = createAuth({ client, db, secret, baseURL: siteUrl, rateLimit: false });
  const limits = {
    ipHeader: "x-forwarded-for",
    perMinute: { reads: 1000, photos: 1000, changes: 1000 },
    contacts: { hour: 3, day: 100 },
  };
  app = createApp({ data: openData, accounts: { auth, db, siteUrl }, limits });
}, 120_000);
afterAll(() => database.stop());

/** Each one has its own internet address, so the limits count them apart. */
const visitor = () =>
  request.agent(app).set({ Origin: siteUrl, "X-Forwarded-For": `10.0.0.${++people}` });
async function landlord() {
  const client = visitor();
  const email = `owner${people}@example.com`;
  const res = await client.post("/api/auth/sign-up/email").send({ name: "Test", email, password });
  expect(res.status).toBe(200);
  expect((await client.patch("/api/me/role").send({ role: "landlord" })).status).toBe(200);
  const { listing } = (await client.post("/api/listings").send(shop)).body;
  return Object.assign(client, { email, userId: res.body.user.id as string, id: listing.id });
}
const count = (name: string, filter = {}) => database.db.collection(name).countDocuments(filter);

describe("an owner's contact", () => {
  it("is not in a search or on the listing, only behind its own address", async () => {
    const owner = await landlord();
    const guest = visitor();
    const search = await guest.get("/api/listings");
    expect(search.body.listings.length).toBeGreaterThan(0);
    expect(search.text).not.toContain(phone);
    expect((await guest.get(`/api/listings/${owner.id}`)).text).not.toContain(phone);

    const opened = await guest.get(`/api/listings/${owner.id}/contact`);
    expect(opened.body).toEqual({ contact: phone });
    expect(opened.headers["cache-control"]).toBe("no-store");
  });

  it("is there for the owner, who edits it", async () => {
    const owner = await landlord();
    expect((await owner.get(`/api/listings/${owner.id}`)).body.listing.contact).toBe(phone);
    expect((await owner.get("/api/me/listings")).body.listings[0].contact).toBe(phone);
  });

  it("stays hidden while the listing is a draft", async () => {
    const owner = await landlord();
    await owner.patch(`/api/listings/${owner.id}`).send({ status: "inactive" });
    const url = `/api/listings/${owner.id}/contact`;
    expect((await visitor().get(url)).status).toBe(404);
    expect((await owner.get(url)).status).toBe(200);
  });

  it("can't be collected by one visitor", async () => {
    const url = `/api/listings/${(await landlord()).id}/contact`;
    const collector = visitor();
    const answers = [];
    for (let i = 0; i < 4; i++) answers.push((await collector.get(url)).status);
    expect(answers).toEqual([200, 200, 200, 429]);
    expect((await visitor().get(url)).status).toBe(200);
  });
});

describe("deleting an account", () => {
  it("needs the right password", async () => {
    const owner = await landlord();
    for (const body of [{}, { password: "" }, { password: "not the password" }]) {
      expect((await owner.post("/api/auth/delete-user").send(body)).status).toBe(400);
    }
    expect((await visitor().post("/api/auth/delete-user").send({ password })).status).toBe(401);
    expect((await owner.get("/api/me")).body.user).not.toBeNull();
    expect(await count("listings", { owner_id: owner.userId })).toBe(1);
  });

  it("removes everything of this person and nothing of others", async () => {
    const [owner, other] = [await landlord(), await landlord()];
    for (const one of [owner, other]) {
      const res = await one.put(`/api/listings/${one.id}/photos`).send({ photos: [photo] });
      expect(res.status).toBe(200);
      await database.db.collection("alerts").insertOne({
        user_id: one.userId,
        type: "coffee_shop",
        area: { kind: "sangkat", id: "sk-120102" },
        area_key: "sangkat:sk-120102",
        known: [],
        release: "test",
        created_at: new Date(),
      });
      await database.db
        .collection<{ _id: string; chat_id: number }>("telegram_links")
        .insertOne({ _id: one.userId, chat_id: people });
    }
    const all = ["user", "account", "session", "listings", "listing_photos", "alerts"];
    const before = await Promise.all(all.map((name) => count(name)));

    expect((await owner.post("/api/auth/delete-user").send({ password })).status).toBe(200);

    expect(await Promise.all(all.map((name) => count(name)))).toEqual(before.map((n) => n - 1));
    for (const name of [...all, "telegram_links"]) {
      const left = JSON.stringify(await database.db.collection(name).find().toArray());
      expect(left).not.toContain(owner.userId);
    }
    expect(await count("telegram_links", { chat_id: { $exists: true } })).toBe(1);
    expect((await owner.get("/api/me")).body.user).toBeNull();
    const again = { email: owner.email, password };
    expect((await visitor().post("/api/auth/sign-in/email").send(again)).status).toBe(401);
    expect((await other.get("/api/me/listings")).body.listings).toHaveLength(1);
  });
});
