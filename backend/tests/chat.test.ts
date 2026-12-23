import { describe, expect, it } from "vitest";
import type { ChatReply } from "../src/chat/reply.js";
import { useApi } from "./helpers.js";

const bkk1 = { lat: 11.5523, lng: 104.9256, radius: 1000, label: "BKK1" };

describe("POST /api/chat", () => {
  const call = useApi();
  const ask = async (message: string, more: object = {}) =>
    (await call<ChatReply>("POST", "/api/chat", { body: { message, context: bkk1, ...more } }))
      .body;

  it("suggests listings and a place on the map", async () => {
    const r = await ask("What can I rent here?");
    expect(r.intent).toBe("property");
    expect(r.suggestedListingIds).toEqual(["p4", "p1", "p7"]);
    expect(r.mapFocus).toEqual({ lat: 11.5523, lng: 104.9256, label: "BKK1" });
  });

  it("understands type, price and area together", async () => {
    expect((await ask("office for rent in Toul Kork under $1,500")).suggestedListingIds).toEqual([
      "p2",
    ]);
    expect((await ask("offices to rent under 1k")).suggestedListingIds).toEqual(["p11"]);
    expect((await ask("shophouse for sale in Mars under $5")).suggestedListingIds).toEqual([]);
  });

  it("answers scores, rankings and comparisons with stored numbers", async () => {
    expect((await ask("Is this area a good fit?")).reply).toContain(
      "BKK1 scores 79 out of 100 for a coffee shop",
    );
    expect((await ask("Which area scores highest for a gym?")).intent).toBe("top");
    expect((await ask("Compare BKK1 and Toul Kork")).reply).toContain("Toul Kork");
  });

  it("answers in Khmer", async () => {
    const r = await ask("តើខ្ញុំអាចជួលអ្វីបាន?", { language: "km" });
    expect(r.intent).toBe("property");
    expect(r.reply).toContain("ក្នុងមួយខែ");
  });

  it("says so when it has no data, and works with no location", async () => {
    expect((await ask("What is the meaning of life?")).intent).toBe("unknown");
    expect((await ask("Is it a good fit?", { context: null })).link?.route).toBe("/explore");
  });

  it("rejects bad input", async () => {
    expect((await call("POST", "/api/chat", { body: { message: "" } })).status).toBe(400);
    expect((await call("POST", "/api/chat", { body: { message: "x".repeat(501) } })).status).toBe(
      400,
    );
    expect(
      (await call("POST", "/api/chat", { body: { message: "hi", context: { lat: 999, lng: 0 } } }))
        .status,
    ).toBe(400);
  });
});
