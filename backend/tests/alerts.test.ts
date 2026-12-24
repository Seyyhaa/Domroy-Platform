import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { OpenData } from "../src/data/load.js";
import type { Place } from "../src/data/places.js";
import { compare, placesIn, remember, type AlertArea } from "../src/modules/alerts/area.js";
import { alertService, MAX_ALERTS } from "../src/modules/alerts/service.js";
import { emojiOf } from "../src/modules/alerts/emoji.js";
import {
  createTelegram,
  menu,
  TelegramError,
  type Message,
} from "../src/modules/alerts/telegram.js";
import { createAuth } from "../src/modules/auth/auth.js";
import { businessTypes } from "../src/modules/business/service.js";
import { openData } from "./helpers/data.js";
import { testDatabase } from "./helpers/database.js";

const siteUrl = "http://localhost:5173";
const secret = "test-secret-that-is-longer-than-32-characters";
const type = "coffee_shop";
const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error("The test data is missing something.");
  return value;
};
const centre = must(openData.areaById.get("8865846ac1fffff"));
const hexArea: AlertArea = { kind: "hex", id: centre.cell, radius: "1000" };
const now = placesIn(openData, type, hexArea);

/** The next release of the places file: everything we have now, with some changes. */
let releases = 0;
function nextRelease(added: Partial<Place>[], change = (p: Place[]) => p): OpenData {
  const { places } = openData;
  const sourceIds = new Map(places.sourceIds);
  const rows = added.map((extra, i): Place => {
    const id = extra.id ?? `p-new${i}`;
    if (!sourceIds.has(id)) sourceIds.set(id, [`overture:new-${id}`]);
    return { ...must(now[0]), name: `Test cafe ${i}`, ...extra, id };
  });
  const byType = new Map(places.byType);
  byType.set(type, [...change(must(places.byType.get(type))), ...rows]);
  return { ...openData, places: { ...places, byType, sourceIds, release: `next-${++releases}` } };
}

let database: Awaited<ReturnType<typeof testDatabase>>;
let auth: ReturnType<typeof createAuth>;
let sent: (Message & { chatId: number })[] = [];
let broken: TelegramError | undefined;
const telegram = {
  webhookSecret: "the-secret",
  username: async () => "domroy_test_bot",
  send: async (chatId: number, message: Message) => {
    if (broken) throw broken;
    sent.push({ chatId, ...message });
  },
};
const service = (data = openData) => alertService({ db: database.db, data, telegram, siteUrl });
let app: ReturnType<typeof createApp>;
let people = 0;

beforeAll(async () => {
  database = await testDatabase();
  const { client, db } = database;
  auth = createAuth({ client, db, secret, baseURL: siteUrl, rateLimit: false });
  app = createApp({ data: openData, accounts: { auth, db, siteUrl, alerts: service() } });
}, 120_000);
afterAll(() => database.stop());
beforeEach(async () => {
  sent = [];
  broken = undefined;
  await database.db.collection("alerts").deleteMany({});
  await database.db.collection("telegram_links").deleteMany({});
});

async function person() {
  const client = request.agent(app).set("Origin", siteUrl);
  const body = {
    name: "Test",
    email: `alerts${++people}@example.com`,
    password: "a long test sentence",
  };
  expect((await client.post("/api/auth/sign-up/email").send(body)).status).toBe(200);
  return client;
}
const write = (chatId: number, text: string, chatType = "private") =>
  request(app)
    .post("/api/telegram/webhook")
    .set("X-Telegram-Bot-Api-Secret-Token", "the-secret")
    .send({ update_id: 1, message: { chat: { id: chatId, type: chatType }, text } });
const codeFrom = (url: string) => new URL(url).searchParams.get("start") ?? "";
async function connected(chatId: number) {
  const client = await person();
  const { url } = (await client.post("/api/telegram/link").send({})).body;
  expect((await write(chatId, `/start ${codeFrom(url)}`)).status).toBe(200);
  return client;
}
const hexBody = { type, hex_id: centre.cell, radius: "1000" };
const last = () => sent.at(-1)?.text ?? "";

describe("creating an alert", () => {
  it("needs an account", async () => {
    expect((await request(app).get("/api/alerts")).status).toBe(401);
    expect((await request(app).post("/api/alerts").send(hexBody)).status).toBe(401);
    expect((await request(app).post("/api/telegram/link").send({})).status).toBe(401);
  });

  it("saves a hexagon and a Sangkat, and only once each", async () => {
    const ana = await person();
    const first = await ana.post("/api/alerts").send(hexBody);
    expect(first.status).toBe(201);
    expect(first.body.alert).toMatchObject({ type, area: hexArea });
    expect((await ana.post("/api/alerts").send(hexBody)).body.alert.id).toBe(first.body.alert.id);
    expect((await ana.post("/api/alerts").send({ type, sangkat_id: "sk-120102" })).status).toBe(
      201,
    );
    const { connected, alerts } = (await ana.get("/api/alerts")).body;
    expect([connected, alerts.length]).toEqual([false, 2]);
    expect(JSON.stringify(alerts)).not.toContain("known");
  });

  it.each([
    [{ type, hex_id: centre.cell }, 400],
    [{ ...hexBody, sangkat_id: "sk-120102" }, 400],
    [{ ...hexBody, type: "castle" }, 400],
    [{ ...hexBody, type: "school" }, 400],
    [{ ...hexBody, radius: "9999" }, 400],
    [{ ...hexBody, user_id: "someone" }, 400],
    [{ ...hexBody, hex_id: "88283082bffffff" }, 404],
    [{ type, sangkat_id: "sk-999999" }, 404],
  ])("refuses %o", async (body, status) => {
    expect((await (await person()).post("/api/alerts").send(body)).status).toBe(status);
  });

  it("stops at the limit", async () => {
    const ana = await person();
    const types = [...openData.places.types].filter((t) => t.group === "food" || t.has_score);
    const statuses = [];
    for (const t of types.slice(0, MAX_ALERTS + 1)) {
      statuses.push((await ana.post("/api/alerts").send({ ...hexBody, type: t.id })).status);
    }
    expect(statuses).toEqual([...Array(MAX_ALERTS).fill(201), 409]);
  });

  it("can only be removed by its owner", async () => {
    const [ana, ben] = [await person(), await person()];
    const { id } = (await ana.post("/api/alerts").send(hexBody)).body.alert;
    expect((await ben.delete(`/api/alerts/${id}`)).status).toBe(404);
    expect((await ana.delete(`/api/alerts/${id}`)).status).toBe(200);
    expect((await ana.delete("/api/alerts/nope")).status).toBe(404);
  });
});

describe("connecting Telegram", () => {
  it("connects with the link, once", async () => {
    const ana = await person();
    await ana.post("/api/alerts").send(hexBody);
    const { url } = (await ana.post("/api/telegram/link").send({})).body;
    expect(url).toMatch(/^https:\/\/t\.me\/domroy_test_bot\?start=[\w-]{32}$/);
    await write(11, `/start ${codeFrom(url)}`);
    expect(sent[0]?.text).toContain("Connected to Domroy");
    expect(sent[0]?.menu).toBe("show");
    expect(last()).toContain(`${now.length} in the open data now`);
    expect((await ana.get("/api/alerts")).body.connected).toBe(true);

    await write(12, `/start ${codeFrom(url)}`);
    expect(last()).toContain("expired or was already used");
    expect(await database.db.collection("telegram_links").countDocuments({ chat_id: 12 })).toBe(0);
  });

  it("refuses an expired code and never stores a readable one", async () => {
    const ana = await person();
    const code = codeFrom((await ana.post("/api/telegram/link").send({})).body.url);
    const links = database.db.collection("telegram_links");
    expect(JSON.stringify(await links.find().toArray())).not.toContain(code);
    await links.updateMany({}, { $set: { code_expires: new Date(0) } });
    await write(13, `/start ${code}`);
    expect((await ana.get("/api/alerts")).body.connected).toBe(false);
  });

  it("refuses messages that are not from Telegram", async () => {
    const url = "/api/telegram/webhook";
    const body = { update_id: 1, message: { chat: { id: 1, type: "private" }, text: "/start" } };
    expect((await request(app).post(url).send(body)).status).toBe(401);
    const wrong = await request(app)
      .post(url)
      .set("X-Telegram-Bot-Api-Secret-Token", "guess")
      .send(body);
    expect(wrong.status).toBe(401);
    expect(sent).toEqual([]);
  });

  it("accepts messages it does not understand, and ignores groups", async () => {
    const odd = await request(app)
      .post("/api/telegram/webhook")
      .set("X-Telegram-Bot-Api-Secret-Token", "the-secret")
      .send({ something: "x".repeat(50_000) });
    expect(odd.status).toBe(200);
    await write(-5, "/start", "group");
    expect(sent).toEqual([]);
  });

  it("answers /alerts, /test, /remove and /stop", async () => {
    const ana = await connected(21);
    await ana.post("/api/alerts").send(hexBody);
    expect(last()).toContain(`The open data has ${now.length} there today`);
    expect(sent.at(-1)?.link?.url).toBe(`${siteUrl}/explore?layer=coffee_shop&hex=${centre.cell}`);
    await write(21, "/alerts");
    expect(last()).toContain("1. ☕ Coffee shop within 1 km");
    expect(last()).toContain("/remove_1");
    await write(21, "/test");
    expect(last()).toMatch(/TEST\..*real, but it is not new/);
    expect(last()).toContain(now[0]?.name);
    for (const [button, answer] of [
      [menu.alerts, "Your alerts"],
      [menu.example, "TEST."],
      [menu.help, "Domroy tells you"],
    ] as const) {
      await write(21, button);
      expect(last()).toContain(answer);
    }
    await write(21, "/remove 5");
    expect(last()).toContain("not in your list");
    expect((await ana.get("/api/alerts")).body.alerts).toHaveLength(1);
    await write(21, "/remove_1");
    expect((await ana.get("/api/alerts")).body.alerts).toHaveLength(0);
    await write(21, "/stop");
    expect(sent.at(-1)?.menu).toBe("hide");
    expect((await ana.get("/api/alerts")).body.connected).toBe(false);
  });

  it("disconnects from the website", async () => {
    const ana = await connected(22);
    await ana.delete("/api/telegram/link");
    expect((await ana.get("/api/alerts")).body.connected).toBe(false);
  });
});

describe("a new release of the open data", () => {
  it("sends nothing when nothing changed", async () => {
    await (await connected(31)).post("/api/alerts").send(hexBody);
    sent = [];
    expect(await service().check()).toBe(0);
    expect(await service(nextRelease([])).check()).toBe(0);
    expect(sent).toEqual([]);
  });

  it("announces a new competitor in the area once, and not one outside it", async () => {
    await (await connected(32)).post("/api/alerts").send(hexBody);
    sent = [];
    const data = nextRelease([
      { name: "Inside", lat: centre.lat, lon: centre.lon },
      { name: "Outside", lat: centre.lat + 0.02, lon: centre.lon },
    ]);
    // Two servers check at the same time, as during a new deploy.
    await Promise.all([service(data).check(), service(data).check()]);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.chatId).toBe(32);
    expect(last()).toContain("New in the open data: 1\n☕ Coffee shop within 1 km");
    expect(last()).toContain("Inside, 0 m away");
    expect(last()).not.toContain("Outside");
    expect(last()).toContain("It may have opened earlier");
    expect(last()).toContain("Source: ");

    // The old server is still running, and then the place is in the next release again.
    await service().check();
    expect(await service(data).check()).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it("uses the border of the Sangkat", async () => {
    const ana = await connected(33);
    await ana.post("/api/alerts").send({ type, sangkat_id: "sk-120102" });
    sent = [];
    const data = nextRelease([{ name: "In Sangkat", lat: 11.552244, lon: 104.922891 }]);
    expect(await service(data).check()).toBe(1);
    expect(last()).toContain("in Sangkat");
    expect(last()).toContain("📍 In Sangkat");
  });

  it("shortens a long list", async () => {
    await (await connected(34)).post("/api/alerts").send(hexBody);
    const many = Array.from({ length: 8 }, () => ({ lat: centre.lat, lon: centre.lon }));
    await service(nextRelease(many)).check();
    expect(last()).toContain("and 3 more");
  });

  it("does not announce a known place that only got a new record", () => {
    const known = now.map((p) => remember(openData, p));
    const named = must(now.find((p) => p.name));
    const renewed = { ...named, id: "p-renewed", lat: named.lat + 0.0005 };
    const data = nextRelease([renewed], (all) => all.filter((p) => p.id !== named.id));
    const { fresh, learned } = compare(data, known, placesIn(data, type, hexArea));
    expect(fresh).toEqual([]);
    expect(learned.map((k) => k.ids)).toEqual([["overture:new-p-renewed"]]);
  });

  it("tries again after Telegram was down", async () => {
    await (await connected(35)).post("/api/alerts").send(hexBody);
    sent = [];
    const data = nextRelease([{ lat: centre.lat, lon: centre.lon }]);
    broken = new TelegramError("sendMessage", 429, "Too Many Requests");
    expect(await service(data).check()).toBe(0);
    broken = undefined;
    expect(await service(data).check()).toBe(1);
  });

  it("forgets a chat that blocked the bot, and catches up after reconnecting", async () => {
    const ana = await connected(36);
    await ana.post("/api/alerts").send(hexBody);
    const data = nextRelease([{ name: "Missed", lat: centre.lat, lon: centre.lon }]);
    broken = new TelegramError("sendMessage", 403, "bot was blocked by the user");
    await service(data).check();
    expect((await ana.get("/api/alerts")).body.connected).toBe(false);

    broken = undefined;
    const later = service(data);
    const { url } = (await ana.post("/api/telegram/link").send({})).body;
    await later.receive({
      update_id: 2,
      message: { chat: { id: 36, type: "private" }, text: `/start ${codeFrom(url)}` },
    });
    expect(last()).toContain("Missed");
  });
});

describe("without a bot", () => {
  it("says that alerts are off, and keeps the rest working", async () => {
    const { db } = database;
    const noBot = request(createApp({ data: openData, accounts: { auth, db, siteUrl } }));
    expect((await noBot.get("/api/alerts")).body.error.code).toBe("no_telegram");
    expect((await noBot.get("/api/listings")).status).toBe(200);
    expect((await request(createApp({ data: openData })).get("/api/alerts")).status).toBe(503);
  });
});

describe("the Telegram client", () => {
  const token = "123:very-secret-token";
  const answering = (body: object) => async () => Response.json(body);

  it("never puts the token in an error", async () => {
    const down = createTelegram(token, async (url) => {
      throw new Error(`could not fetch ${String(url)}`);
    });
    const refused = createTelegram(
      token,
      answering({ ok: false, error_code: 401, description: "Unauthorized" }),
    );
    for (const client of [down, refused]) {
      const error = await client.send(1, { text: "hi" }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(TelegramError);
      expect(String(error)).not.toContain("secret-token");
    }
  });

  it("puts the map on a button, but not a laptop's address, which Telegram refuses", async () => {
    const asked: { text: string; reply_markup?: object }[] = [];
    const client = createTelegram(token, async (_url, init) => {
      asked.push(JSON.parse(String(init?.body)) as { text: string });
      return Response.json({ ok: true, result: {} });
    });
    const to = (url: string) => ({ text: "Hi", link: { label: "Map", url } });
    await client.send(1, to("https://domroy.example/explore"));
    await client.send(1, to("http://localhost:5173/explore"));
    await client.send(1, { text: "Hi", menu: "show" });
    expect(asked[0]).toMatchObject({
      text: "Hi",
      reply_markup: { inline_keyboard: [[{ text: "Map", url: "https://domroy.example/explore" }]] },
    });
    expect(asked[1]?.text).toContain("http://localhost:5173/explore");
    expect(asked[1]?.reply_markup).toBeUndefined();
    expect(JSON.stringify(asked[2]?.reply_markup)).toContain(menu.alerts);
  });

  it("has its own picture for every shop type", () => {
    const types = businessTypes(openData).map((t) => t.id);
    expect(types.filter((t) => emojiOf(t) === "📍")).toEqual([]);
    expect(new Set(types.map(emojiOf)).size).toBe(types.length);
  });

  it("registers the webhook with a secret that is not the token", async () => {
    let asked: Record<string, unknown> = {};
    const client = createTelegram(token, async (_url, init) => {
      asked = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({ ok: true, result: true });
    });
    await client.setWebhook("https://api.example/api/telegram/webhook");
    expect(asked.secret_token).toBe(client.webhookSecret);
    expect(client.webhookSecret).toMatch(/^[0-9a-f]{64}$/);
    expect(asked.allowed_updates).toEqual(["message"]);
  });
});
