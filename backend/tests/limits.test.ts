import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readEnv } from "../src/config/env.js";
import { openData } from "./helpers/data.js";

const perMinute = { reads: 3, photos: 5, changes: 2 };
const build = () =>
  createApp({ data: openData, limits: { ipHeader: "x-forwarded-for", perMinute } });

type Method = "get" | "post";
async function statuses(
  app: ReturnType<typeof build>,
  times: number,
  path: string,
  method: Method,
) {
  const all: number[] = [];
  for (let i = 0; i < times; i++) {
    all.push((await request(app)[method](path).set("X-Forwarded-For", "1.1.1.1")).status);
  }
  return all;
}

describe("limits for one visitor", () => {
  it("stop a visitor who sends too much, but not the next visitor", async () => {
    const app = build();
    expect(await statuses(app, 4, "/api/sangkats", "get")).toEqual([200, 200, 200, 429]);

    const stopped = await request(app).get("/api/recommend").set("X-Forwarded-For", "1.1.1.1");
    expect(stopped.status).toBe(429);
    expect(stopped.body.error.code).toBe("too_many");
    const next = await request(app).get("/api/sangkats").set("X-Forwarded-For", "2.2.2.2");
    expect(next.status).toBe(200);
  });

  it("count reads, photos and changes apart", async () => {
    // Without a database, photos and sign-in answer 503 until the limit is reached.
    const app = build();
    expect(await statuses(app, 3, "/api/auth/sign-in/email", "post")).toEqual([503, 503, 429]);
    const photos = await statuses(app, 6, "/api/photos/64b000000000000000000001", "get");
    expect(photos).toEqual([503, 503, 503, 503, 503, 429]);
    expect(await statuses(app, 1, "/api/sangkats", "get")).toEqual([200]);
  });

  it("never stop the health check or Telegram's webhook", async () => {
    const app = build();
    expect(await statuses(app, 10, "/api/health", "get")).toEqual(Array(10).fill(200));
    expect(await statuses(app, 10, "/api/telegram/webhook", "post")).not.toContain(429);
  });

  it("let 100 people on the Wi-Fi of one event open the map in the same minute", async () => {
    const app = createApp({ data: openData, limits: { ipHeader: "x-forwarded-for" } });
    const server = app.listen(0);
    const seen = new Set<number>();
    try {
      for (let person = 0; person < 100; person++) {
        const visit = Array.from({ length: 21 }, () =>
          request(server).get("/api/place-types").set("X-Forwarded-For", "1.1.1.1"),
        );
        for (const answer of await Promise.all(visit)) seen.add(answer.status);
      }
    } finally {
      server.close();
    }
    expect([...seen]).toEqual([200]);
  }, 30_000);

  it("use the usual header when the setting is empty", () => {
    expect(readEnv({ CLIENT_IP_HEADER: "" }).CLIENT_IP_HEADER).toBe("x-forwarded-for");
  });
});
