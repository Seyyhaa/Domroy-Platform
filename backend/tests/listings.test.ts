import { describe, expect, it } from "vitest";
import type { Listing, Pin } from "../src/listings/types.js";
import { ALICE, BOB, useApi, type ErrorBody } from "./helpers.js";

interface Page {
  items: Listing[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
const pixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const shop = {
  title: "Test shop",
  type: "Retail",
  deal: "rent",
  price: 900,
  size: 50,
  areaId: "bkk1",
  x: 455,
  y: 465,
  agent: "Dara | 012 345 678",
};

describe("GET /api/listings", () => {
  const call = useApi();
  const search = async (query: string) => (await call<Page>("GET", `/api/listings${query}`)).body;

  it("returns the 14 sample listings with everything a card and a pin need", async () => {
    const { items, total } = await search("");
    expect(total).toBe(14);
    expect(items[0]).toMatchObject({
      id: "p1",
      title: "Corner shophouse",
      type: "Shophouse",
      deal: "rent",
      price: 1800,
      size: 96,
      areaId: "bkk1",
      imageUrl: "/img/shophouse.jpg",
      verified: true,
      isDemo: true,
      mine: false,
      status: "Published",
    });
    for (const l of items) {
      expect(l.lat > 11.4 && l.lat < 11.7).toBe(true);
      expect(l.lng > 104.8 && l.lng < 105.1).toBe(true);
    }
  });

  it("combines every marketplace filter", async () => {
    const { items } = await search("?deal=rent&type=Retail&maxPrice=1000&verified=true&sort=low");
    expect(items.map((l) => l.id)).toEqual(["p5", "p12", "p9"]);
    expect((await search("?areaId=bkk1&deal=rent")).items.map((l) => l.id)).toEqual([
      "p1",
      "p4",
      "p7",
    ]);
    expect((await search("?minSize=200&sort=size")).items.map((l) => l.id)).toEqual(["p14", "p7"]);
    expect((await search("?ids=p3,p9,nope")).total).toBe(2);
  });

  it("searches titles and features, and treats % as a plain character", async () => {
    expect((await search("?q=river%20view")).items.map((l) => l.id)).toEqual(["p3", "p14"]);
    expect((await search("?q=%25")).total).toBe(0);
  });

  it("pages without gaps or repeats", async () => {
    const ids: string[] = [];
    for (const page of [1, 2, 3]) {
      const res = await search(`?pageSize=5&page=${page}&sort=high`);
      expect(res.totalPages).toBe(3);
      ids.push(...res.items.map((l) => l.id));
    }
    expect(new Set(ids).size).toBe(14);
    expect((await search("?page=9")).items).toEqual([]);
  });

  it("explains bad filters", async () => {
    const { status, body } = await call<ErrorBody>(
      "GET",
      "/api/listings?deal=lease&pageSize=500&maxPrice=abc",
    );
    expect(status).toBe(400);
    expect(Object.keys(body.error.fields ?? {}).sort()).toEqual(["deal", "maxPrice", "pageSize"]);
  });
});

describe("GET /api/pins", () => {
  const call = useApi();

  it("returns normalized pins inside a map window", async () => {
    const { body } = await call<{ items: Pin[] }>(
      "GET",
      "/api/pins?bbox=11.545,104.915,11.56,104.935",
    );
    expect(body.items.map((p) => p.id).sort()).toEqual(["p1", "p4", "p7"]);
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual(
      ["category", "deal", "id", "imageUrl", "lat", "lng", "price", "title"].sort(),
    );
  });

  it("rejects a broken window", async () => {
    expect((await call("GET", "/api/pins?bbox=1,2,3")).status).toBe(400);
    expect((await call("GET", "/api/pins?bbox=12,104,11,105")).status).toBe(400);
  });
});

describe("adding, changing and deleting a listing", () => {
  const call = useApi();

  it("goes through its whole life", async () => {
    const made = await call<Listing>("POST", "/api/listings", {
      client: ALICE,
      body: { ...shop, photos: [pixel] },
    });
    expect(made.status).toBe(201);
    const { id, photos } = made.body;
    expect(made.body).toMatchObject({
      mine: true,
      verified: false,
      isDemo: false,
      imageUrl: photos[0],
    });
    expect((await call("GET", photos[0] ?? "")).headers.get("content-type")).toBe("image/png");

    const seen = await call<Listing>("GET", `/api/listings/${id}`, { client: BOB });
    expect(seen.body.mine).toBe(false);
    expect(JSON.stringify(seen.body).includes(ALICE)).toBe(false);

    expect(
      (await call("PATCH", `/api/listings/${id}`, { client: BOB, body: { price: 1 } })).status,
    ).toBe(403);
    expect((await call("DELETE", `/api/listings/${id}`, { client: BOB })).status).toBe(403);
    expect((await call("DELETE", `/api/listings/${id}`)).status).toBe(401);

    const hidden = await call<Listing>("PATCH", `/api/listings/${id}`, {
      client: ALICE,
      body: { price: 950, status: "Draft" },
    });
    expect(hidden.body).toMatchObject({ price: 950, title: "Test shop", photos });
    expect((await call("GET", `/api/listings/${id}`, { client: BOB })).status).toBe(404);
    expect((await call("GET", `/api/listings/${id}`, { client: ALICE })).status).toBe(200);

    expect((await call("DELETE", `/api/listings/${id}`, { client: ALICE })).status).toBe(204);
    expect((await call("GET", `/api/listings/${id}`, { client: ALICE })).status).toBe(404);
    expect((await call("GET", photos[0] ?? "")).status).toBe(404);
  });

  it("keeps an ID the app made, once", async () => {
    const body = { ...shop, id: "mine-abc12345" };
    expect((await call("POST", "/api/listings", { client: ALICE, body })).status).toBe(201);
    expect((await call("POST", "/api/listings", { client: BOB, body })).status).toBe(409);
    expect(
      (await call("POST", "/api/listings", { client: ALICE, body: { ...shop, id: "p1" } })).status,
    ).toBe(400);
  });

  it("lists every problem at once", async () => {
    const { status, body } = await call<ErrorBody>("POST", "/api/listings", {
      client: ALICE,
      body: { ...shop, title: " ", price: 0, size: "big", x: 5000, verified: true },
    });
    expect(status).toBe(400);
    expect(Object.keys(body.error.fields ?? {}).sort()).toEqual([
      "price",
      "size",
      "title",
      "verified",
      "x",
    ]);
  });

  it("refuses unknown areas, fake images and sample listings", async () => {
    const send = (body: unknown) => call("POST", "/api/listings", { client: ALICE, body });
    expect((await send({ ...shop, areaId: "mars" })).status).toBe(400);
    expect((await send({ ...shop, photos: ["data:image/png;base64,aGVsbG8="] })).status).toBe(400);
    expect((await send({ ...shop, photos: ["/uploads/../../etc/passwd"] })).status).toBe(400);
    expect((await call("DELETE", "/api/listings/p1", { client: ALICE })).status).toBe(403);
    expect((await send("{oops")).status).toBe(400);
  });
});
