import { execFileSync } from "node:child_process";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createAuth } from "../src/modules/auth/auth.js";
import { openData } from "./helpers/data.js";
import { testDatabase } from "./helpers/database.js";

const siteUrl = "http://localhost:5173";
const password = "a long test sentence";
const secret = "test-secret-that-is-longer-than-32-characters";
const pin = { lat: 11.6491, lon: 104.896271 };
const shop = {
  transaction_type: "rent",
  property_type: "shop_house",
  price_usd: 450,
  size_m2: 80,
  contact: "012 000 000",
  ...pin,
};

let database: Awaited<ReturnType<typeof testDatabase>>;
let app: ReturnType<typeof createApp>;
let people = 0;

const build = (rateLimit: boolean) => {
  const { client, db } = database;
  const auth = createAuth({ client, db, secret, baseURL: siteUrl, rateLimit });
  return createApp({ data: openData, accounts: { auth, db, siteUrl } });
};

beforeAll(async () => {
  database = await testDatabase();
  app = build(false);
}, 120_000);
afterAll(() => database.stop());
beforeEach(async () => {
  await database.db.collection("listings").deleteMany({});
  await database.db.collection("listing_photos").deleteMany({});
});

const agent = () => request.agent(app).set("Origin", siteUrl);
async function person(role: "user" | "landlord" | "broker" | "admin" = "user") {
  const email = `person${++people}@example.com`;
  const client = agent();
  const res = await client.post("/api/auth/sign-up/email").send({ name: "Test", email, password });
  expect(res.status).toBe(200);
  if (role === "admin") {
    await database.db.collection("user").updateOne({ email }, { $set: { role } });
  } else if (role !== "user") {
    expect((await client.patch("/api/me/role").send({ role })).status).toBe(200);
  }
  return Object.assign(client, { email });
}
const roleOf = async (client: ReturnType<typeof agent>) =>
  (await client.get("/api/me")).body.user?.role;

describe("sign-in", () => {
  it("signs up, signs out and signs in again", async () => {
    const ana = await person();
    expect((await ana.get("/api/me")).body.user).toMatchObject({ email: ana.email, role: "user" });
    await ana.post("/api/auth/sign-out").send({});
    expect((await ana.get("/api/me")).body.user).toBeNull();
    const res = await ana.post("/api/auth/sign-in/email").send({ email: ana.email, password });
    expect(res.status).toBe(200);
    expect(await roleOf(ana)).toBe("user");
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const ana = await person();
    const url = "/api/auth/sign-in/email";
    const wrong = await agent().post(url).send({ email: ana.email, password: "not the password" });
    const unknown = await agent().post(url).send({ email: "nobody@example.com", password });
    expect(wrong.status).toBe(401);
    expect([unknown.status, unknown.body]).toEqual([wrong.status, wrong.body]);
  });

  it("refuses a short password and never stores a readable one", async () => {
    const body = { name: "Test", email: "short@example.com", password: "only14letters!" };
    expect((await agent().post("/api/auth/sign-up/email").send(body)).status).toBe(400);
    await person();
    const stored = JSON.stringify(await database.db.collection("account").find().toArray());
    expect(stored).not.toContain(password);
  });

  it("uses a cookie that scripts cannot read", async () => {
    const body = { name: "Test", email: `person${++people}@example.com`, password };
    const res = await agent().post("/api/auth/sign-up/email").send(body);
    expect(String(res.headers["set-cookie"])).toMatch(/HttpOnly/i);
    expect(String(res.headers["set-cookie"])).toMatch(/SameSite=Lax/i);
  });

  it("limits sign-in attempts per visitor", async () => {
    const limited = build(true);
    const attempt = (ip: string) =>
      request(limited)
        .post("/api/auth/sign-in/email")
        .set({ Origin: siteUrl, "X-Forwarded-For": ip })
        .send({ email: "nobody@example.com", password });
    const answers = [];
    for (let i = 0; i < 61; i++) answers.push((await attempt("203.0.113.7")).status);
    expect(answers.slice(0, 60)).toEqual(Array(60).fill(401));
    expect(answers[60]).toBe(429);
    expect((await attempt("203.0.113.8")).status).toBe(401);
    // Each try really checks a password, which is slow on purpose.
  }, 60_000);
});

describe("roles", () => {
  it("cannot be set at sign-up", async () => {
    const client = agent();
    const body = { name: "Test", email: `person${++people}@example.com`, password, role: "admin" };
    await client.post("/api/auth/sign-up/email").send(body);
    expect(await roleOf(client)).not.toBe("admin");
    const saved = await database.db.collection("user").findOne({ email: body.email });
    expect(saved?.role ?? "user").toBe("user");
  });

  it("cannot be set through a profile update", async () => {
    const ana = await person();
    await ana.post("/api/auth/update-user").send({ name: "Ana", role: "admin" });
    expect(await roleOf(ana)).toBe("user");
  });

  it("never offers admin", async () => {
    const ana = await person();
    expect((await ana.patch("/api/me/role").send({ role: "admin" })).status).toBe(400);
    expect(await roleOf(ana)).toBe("user");
  });

  it("needs an account", async () => {
    expect((await agent().patch("/api/me/role").send({ role: "broker" })).status).toBe(401);
  });

  it("make-admin changes an existing account", async () => {
    const ana = await person();
    const env = { ...process.env, MONGODB_URI: database.uri, BETTER_AUTH_SECRET: secret };
    const cwd = path.resolve(import.meta.dirname, "..");
    execFileSync("npx", ["tsx", "src/scripts/make-admin.ts", ana.email], { cwd, env });
    expect(await roleOf(ana)).toBe("admin");
    expect((await ana.patch("/api/me/role").send({ role: "user" })).status).toBe(403);
  });
});

describe("posting a listing", () => {
  it("works for a landlord and a broker, and takes the place from the pin", async () => {
    for (const role of ["landlord", "broker"] as const) {
      const res = await (await person(role)).post("/api/listings").send(shop);
      expect(res.status).toBe(201);
      expect(res.body.listing).toMatchObject({
        ...shop,
        h3_id: "8865846999fffff",
        sangkat_id: openData.hexById.get("8865846999fffff")?.sangkat_id,
        is_demo: false,
        status: "active",
      });
      expect(res.body.listing).not.toHaveProperty("owner_id");
    }
    expect((await agent().get("/api/listings")).body.listings).toHaveLength(2);
  });

  it("is refused for visitors and plain users", async () => {
    expect((await agent().post("/api/listings").send(shop)).status).toBe(401);
    expect((await (await person("user")).post("/api/listings").send(shop)).status).toBe(403);
  });

  it.each([
    { owner_id: "someone" },
    { is_demo: true },
    { h3_id: "8865846999fffff" },
    { sangkat_id: "sk-120101" },
    { locked: true },
    { price_usd: 0 },
    { price_usd: "450" },
    { size_m2: -1 },
    { property_type: "castle" },
    { contact: "" },
  ])("refuses %o", async (extra) => {
    const landlord = await person("landlord");
    const res = await landlord.post("/api/listings").send({ ...shop, ...extra });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_input");
  });

  it("refuses a pin outside Phnom Penh", async () => {
    const landlord = await person("landlord");
    const res = await landlord.post("/api/listings").send({ ...shop, lat: 13.36, lon: 103.86 });
    expect(res.body.error.code).toBe("outside_city");
  });

  it("refuses a copy, even when both arrive together", async () => {
    const landlord = await person("landlord");
    const both = await Promise.all([1, 2].map(() => landlord.post("/api/listings").send(shop)));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("stops after five listings in an hour", async () => {
    const landlord = await person("landlord");
    for (let i = 1; i <= 5; i++) {
      const res = await landlord.post("/api/listings").send({ ...shop, price_usd: i });
      expect(res.status).toBe(201);
    }
    expect((await landlord.post("/api/listings").send(shop)).status).toBe(429);
  });

  it("is refused when another website sends it", async () => {
    const landlord = await person("landlord");
    const res = await landlord
      .post("/api/listings")
      .set("Origin", "https://evil.example")
      .send(shop);
    expect(res.status).toBe(403);
  });
});

describe("changing a listing", () => {
  it("is only for its owner and admins", async () => {
    const [owner, other, admin] = [
      await person("landlord"),
      await person("broker"),
      await person("admin"),
    ];
    const { id } = (await owner.post("/api/listings").send(shop)).body.listing;
    const url = `/api/listings/${id}`;
    expect((await agent().patch(url).send({ price_usd: 1 })).status).toBe(401);
    expect((await other.patch(url).send({ price_usd: 1 })).status).toBe(403);
    expect((await owner.patch(url).send({ price_usd: 500 })).body.listing.price_usd).toBe(500);

    expect((await admin.patch(url).send({ status: "inactive" })).status).toBe(200);
    const back = await owner.patch(url).send({ status: "active" });
    expect(back.body.error.code).toBe("locked");
  });

  it("hides an inactive listing from everyone except its owner", async () => {
    const owner = await person("landlord");
    const { id } = (await owner.post("/api/listings").send(shop)).body.listing;
    await owner.patch(`/api/listings/${id}`).send({ status: "inactive" });
    expect((await agent().get("/api/listings")).body.listings).toEqual([]);
    expect((await agent().get(`/api/listings/${id}`)).status).toBe(404);
    expect((await owner.get(`/api/listings/${id}`)).status).toBe(200);
    expect((await owner.get("/api/me/listings")).body.listings).toHaveLength(1);
  });

  it("moves the hexagon and Sangkat with the pin", async () => {
    const owner = await person("landlord");
    const { id, h3_id } = (await owner.post("/api/listings").send(shop)).body.listing;
    const moved = await owner
      .patch(`/api/listings/${id}`)
      .send({ lat: 11.552244, lon: 104.922891 });
    expect(moved.body.listing.h3_id).not.toBe(h3_id);
    expect(moved.body.listing.sangkat_id).toBe("sk-120102");
    expect((await owner.patch(`/api/listings/${id}`).send({ lat: 11.5 })).status).toBe(400);
  });

  it("refuses an unknown id", async () => {
    const owner = await person("landlord");
    expect((await owner.patch("/api/listings/nope").send({ price_usd: 1 })).status).toBe(404);
  });
});

describe("listing details and photos", () => {
  const jpeg = (size = 40) =>
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(size, 1)]).toString("base64");
  const post = async (owner: Awaited<ReturnType<typeof person>>, extra = {}) => {
    const res = await owner.post("/api/listings").send({ ...shop, ...extra });
    expect(res.status).toBe(201);
    return res.body.listing;
  };

  it("keeps the title, description and features", async () => {
    const ana = await person("landlord");
    const words = { title: "Corner shop", description: "Near a market.", features: ["Parking"] };
    const { id } = await post(ana, words);
    expect((await agent().get(`/api/listings/${id}`)).body.listing).toMatchObject(words);
    const plain = await post(ana, { price_usd: 900 });
    expect(plain).toMatchObject({ title: "", description: "", features: [], photos: [] });
  });

  it("adds, keeps and removes photos", async () => {
    const ana = await person("landlord");
    const { id } = await post(ana);
    const url = `/api/listings/${id}/photos`;
    const two = await ana.put(url).send({ photos: [jpeg(), jpeg(280_000)] });
    expect(two.status).toBe(200);
    const [first, second] = two.body.listing.photos;
    const shown = await agent().get(second);
    expect([shown.status, shown.type, shown.body.length]).toEqual([200, "image/jpeg", 280_003]);

    const kept = await ana.put(url).send({ photos: [second.split("/").pop()] });
    expect(kept.body.listing.photos).toEqual([second]);
    expect((await agent().get(first)).status).toBe(404);

    await ana.patch(`/api/listings/${id}`).send({ status: "inactive" });
    expect((await agent().get(second)).status).toBe(404);
    expect((await ana.get(second)).status).toBe(200);
  });

  it("starts as a draft and can be deleted, by its owner only", async () => {
    const ana = await person("landlord");
    const { id } = await post(ana, { status: "inactive" });
    const url = `/api/listings/${id}`;
    expect((await agent().get(url)).status).toBe(404);
    await ana.patch(url).send({ status: "active" });
    await ana.put(`${url}/photos`).send({ photos: [jpeg()] });
    const bob = await person("landlord");
    expect((await bob.delete(url)).status).toBe(403);
    expect((await agent().delete(url)).status).toBe(401);
    expect((await ana.delete(url)).status).toBe(200);
    expect((await ana.get(url)).status).toBe(404);
    expect(await database.db.collection("listing_photos").countDocuments({})).toBe(0);
  });

  it("refuses other files, too many photos and other people", async () => {
    const ana = await person("landlord");
    const { id } = await post(ana);
    const url = `/api/listings/${id}/photos`;
    const html = Buffer.from("<script>alert(1)</script>").toString("base64");
    expect((await ana.put(url).send({ photos: [html] })).status).toBe(400);
    expect((await ana.put(url).send({ photos: [jpeg(307_300)] })).status).toBe(400);
    expect((await ana.put(url).send({ photos: Array(5).fill(jpeg()) })).status).toBe(400);
    const bob = await person("landlord");
    expect((await bob.put(url).send({ photos: [jpeg()] })).status).toBe(403);
    expect(
      (
        await agent()
          .put(url)
          .send({ photos: [jpeg()] })
      ).status,
    ).toBe(401);
    expect(await database.db.collection("listing_photos").countDocuments({})).toBe(0);
  });
});

describe("searching listings", () => {
  it("filters, and says which kind of search it used", async () => {
    const owner = await person("landlord");
    await owner.post("/api/listings").send(shop);
    await owner.post("/api/listings").send({ ...shop, transaction_type: "sale", price_usd: 90000 });
    const get = async (query: string) => (await agent().get(`/api/listings?${query}`)).body;
    expect(await get("h3_id=8865846999fffff&max_price=500")).toMatchObject({
      search_mode: "hex",
      listings: [{ price_usd: 450 }],
    });
    expect((await get("sangkat_id=sk-120101")).search_mode).toBe("sangkat");
    expect((await get("sangkat_id=sk-120101")).listings).toEqual([]);
    expect((await get("transaction_type=sale")).listings).toHaveLength(1);
  });

  it("refuses two search areas at once and unknown filters", async () => {
    const both = "/api/listings?h3_id=8865846999fffff&sangkat_id=sk-120101";
    expect((await agent().get(both)).status).toBe(400);
    expect((await agent().get("/api/listings?status=inactive")).status).toBe(400);
  });
});

describe("demo listings", () => {
  it("are labelled, have no owner, and are not added twice", async () => {
    const env = { ...process.env, MONGODB_URI: database.uri, BETTER_AUTH_SECRET: secret };
    const cwd = path.resolve(import.meta.dirname, "..");
    const seed = () =>
      execFileSync("npx", ["tsx", "src/scripts/seed-demo.ts"], { cwd, env, encoding: "utf8" });
    expect(seed()).toContain("Added 14 of 14");
    expect(seed()).toContain("Added 0 of 14");
    const { listings } = (await agent().get("/api/listings")).body;
    expect(listings).toHaveLength(14);
    expect(listings.every((l: { is_demo: boolean }) => l.is_demo)).toBe(true);
  }, 20_000);
});

describe("without a database", () => {
  it("keeps the open data working", async () => {
    const mapOnly = request(createApp({ data: openData }));
    expect((await mapOnly.get("/api/recommend?vertical=clinic")).status).toBe(200);
    expect((await mapOnly.get("/api/listings")).status).toBe(503);
    expect((await mapOnly.get("/api/me")).status).toBe(503);
  });
});
