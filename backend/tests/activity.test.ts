import { describe, expect, it } from "vitest";
import { ALICE, BOB, ORIGIN, useApi } from "./helpers.js";

describe("saved properties", () => {
  const call = useApi();

  it("belong to one browser and can be saved twice safely", async () => {
    expect((await call("PUT", "/api/saved/p4", { client: ALICE })).status).toBe(204);
    expect((await call("PUT", "/api/saved/p4", { client: ALICE })).status).toBe(204);
    expect((await call("GET", "/api/saved", { client: ALICE })).body).toEqual({ items: ["p4"] });
    expect((await call("GET", "/api/saved", { client: BOB })).body).toEqual({ items: [] });
    expect((await call("DELETE", "/api/saved/p4", { client: ALICE })).status).toBe(204);
    expect((await call("GET", "/api/saved", { client: ALICE })).body).toEqual({ items: [] });
  });

  it("need a real listing and a client ID", async () => {
    expect((await call("PUT", "/api/saved/nope", { client: ALICE })).status).toBe(404);
    expect((await call("GET", "/api/saved")).status).toBe(401);
    expect((await call("GET", "/api/saved", { client: "short" })).status).toBe(400);
  });
});

describe("messages to agents", () => {
  const call = useApi();

  it("are stored and only shown to the sender", async () => {
    const sent = await call("POST", "/api/inquiries", {
      client: ALICE,
      body: { listingId: "p1", message: " Is it free? " },
    });
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({ listingId: "p1", message: "Is it free?" });
    expect(
      (await call<{ items: unknown[] }>("GET", "/api/inquiries", { client: ALICE })).body.items,
    ).toHaveLength(1);
    expect(
      (await call<{ items: unknown[] }>("GET", "/api/inquiries", { client: BOB })).body.items,
    ).toHaveLength(0);
  });

  it("can't be empty or about a missing listing", async () => {
    expect(
      (
        await call("POST", "/api/inquiries", {
          client: ALICE,
          body: { listingId: "p1", message: "" },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call("POST", "/api/inquiries", {
          client: ALICE,
          body: { listingId: "x", message: "Hi" },
        })
      ).status,
    ).toBe(404);
  });
});

describe("pictures, CORS and errors", () => {
  const call = useApi();

  it("serves the three Domroy photos and nothing outside the folder", async () => {
    for (const name of ["office", "shopfront", "shophouse"]) {
      const { status, headers } = await call("GET", `/img/${name}.jpg`);
      expect(status).toBe(200);
      expect(headers.get("content-type")).toBe("image/jpeg");
    }
    expect((await call("GET", "/img/..%2f..%2fpackage.json")).status >= 400).toBe(true);
  });

  it("allows only the frontend's address", async () => {
    const from = async (origin: string) =>
      (await call("OPTIONS", "/api/listings", { headers: { Origin: origin } })).headers.get(
        "access-control-allow-origin",
      );
    expect(await from(ORIGIN)).toBe(ORIGIN);
    expect(await from("https://evil.example")).toBe(null);
  });

  it("answers unknown addresses with JSON", async () => {
    const { status, body } = await call("GET", "/api/nope");
    expect(status).toBe(404);
    expect(body).toMatchObject({ error: { code: "not_found" } });
  });

  it("limits how many messages one address can send", async () => {
    const statuses = [];
    for (let i = 0; i < 70; i++)
      statuses.push((await call("PUT", "/api/saved/p1", { client: ALICE })).status);
    expect(statuses[0]).toBe(204);
    expect(statuses.includes(429)).toBe(true);
  });
});
