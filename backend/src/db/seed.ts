import { readFileSync } from "node:fs";
import { transaction, type Database } from "./open.js";

export const readSeed = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../seed/${name}`, import.meta.url), "utf8")) as T;

interface SeedArea {
  id: string;
  name: string;
  khmer: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
}
interface SeedScore {
  areaId: string;
  category: string;
  score: number;
  demand: number;
  access: number;
  room: number;
  competitors: number;
  direct: number;
}
export interface SeedChat {
  answers: { areaId: string; category: string; intent: string; en: string; km: string }[];
  top: { category: string; en: string; km: string }[];
  phrases: Record<string, string>;
}
interface SeedListing {
  id: string;
  title: string;
  type: string;
  deal: string;
  price: number;
  size: number;
  areaId: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  verified: boolean;
  features: string[];
  description: string;
  agent: string;
  image: string;
}

/**
 * Loads the sample areas, scores and listings. Safe to run again: it refreshes the sample rows
 * and never touches listings, saved items or messages that people added.
 */
export function seed(db: Database): { areas: number; scores: number; listings: number } {
  const areas = readSeed<SeedArea[]>("areas.json");
  const scores = readSeed<SeedScore[]>("area-scores.json");
  const chat = readSeed<SeedChat>("chat.json");
  const listings = readSeed<SeedListing[]>("listings.json");

  transaction(db, () => {
    const area = db.prepare(
      `INSERT INTO areas (id, name, khmer, x, y, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, khmer = excluded.khmer,
         x = excluded.x, y = excluded.y, lat = excluded.lat, lng = excluded.lng`,
    );
    for (const a of areas) area.run(a.id, a.name, a.khmer, a.x, a.y, a.lat, a.lng);

    const score = db.prepare(
      `INSERT OR REPLACE INTO area_scores
         (area_id, category, score, demand, access, room, competitors, direct)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const s of scores) {
      const { areaId, category, demand, access, room, competitors, direct } = s;
      score.run(areaId, category, s.score, demand, access, room, competitors, direct);
    }

    /* "*" holds answers about the whole city, such as which area scores highest. */
    const reply = db.prepare(
      "INSERT OR REPLACE INTO chat_answers (area_id, category, intent, en, km) VALUES (?, ?, ?, ?, ?)",
    );
    for (const a of chat.answers) reply.run(a.areaId, a.category, a.intent, a.en, a.km);
    for (const a of chat.top) reply.run("*", a.category, "top", a.en, a.km);

    const listing = db.prepare(
      `INSERT INTO listings
         (id, title, type, deal, price, size, area_id, x, y, lat, lng, verified, features,
          description, agent, image, is_demo, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET title = excluded.title, type = excluded.type,
         deal = excluded.deal, price = excluded.price, size = excluded.size,
         area_id = excluded.area_id, x = excluded.x, y = excluded.y, lat = excluded.lat,
         lng = excluded.lng, verified = excluded.verified, features = excluded.features,
         description = excluded.description, agent = excluded.agent, image = excluded.image,
         position = excluded.position
       WHERE is_demo = 1`,
    );
    const now = "2026-12-21T00:00:00.000Z";
    listings.forEach((l, i) => {
      listing.run(
        l.id,
        l.title,
        l.type,
        l.deal,
        l.price,
        l.size,
        l.areaId,
        l.x,
        l.y,
        l.lat,
        l.lng,
        Number(l.verified),
        JSON.stringify(l.features),
        l.description,
        l.agent,
        l.image,
        i,
        now,
        now,
      );
    });
  });
  return { areas: areas.length, scores: scores.length, listings: listings.length };
}
