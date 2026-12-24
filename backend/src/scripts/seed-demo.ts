import "../config/load-env-file.js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { readEnv } from "../config/env.js";
import { loadOpenData } from "../data/load.js";
import { createDatabase } from "../db/client.js";
import type { ListingDoc } from "../modules/marketplace/repo.js";
import { dedupeKey, placeFromPin } from "../modules/marketplace/service.js";

/** Loads the invented example listings. Safe to run again: existing ones stay as they are. */
const env = readEnv();
if (!env.MONGODB_URI) throw new Error("Set MONGODB_URI first.");

const file = z.object({
  items: z.array(
    z.object({
      in: z.string(),
      deal: z.enum(["rent", "sale"]),
      kind: z.string(),
      size_m2: z.number(),
      price: z.number(),
    }),
  ),
});
const source = path.join(env.DATA_DIR, "domroy-data", "demo", "listings.json");
const { items } = file.parse(JSON.parse(await readFile(source, "utf8")));
const data = await loadOpenData(env.DATA_DIR);
const { client, db } = createDatabase(env.MONGODB_URI);

/** Mixes the kinds, so the newest listings are not all shops: shop, shophouse, office, shop... */
const kindOf = (kind: string) =>
  kind === "Shophouse" ? 1 : ["Office floor", "Clinic space"].includes(kind) ? 2 : 0;
const turnOf = (item: (typeof items)[number]) =>
  items.filter((other) => kindOf(other.kind) === kindOf(item.kind)).indexOf(item);
const mixed = [...items].sort((a, b) => turnOf(a) - turnOf(b) || kindOf(a.kind) - kindOf(b.kind));
const startedAt = Date.now();

try {
  let added = 0;
  for (const [i, item] of mixed.entries()) {
    const sangkat = data.sangkats.find((s) => s.name === item.in);
    if (!sangkat) throw new Error(`Unknown Sangkat: ${item.in}`);
    // Put the pin in the Sangkat's most populated hexagon, or on its label point.
    const hex = data.hexes
      .filter((h) => h.sangkat_id === sangkat.sangkat_id)
      .sort((a, b) => b.population - a.population)[0];
    const centre = hex && data.areaById.get(hex.hex_id);
    const label = { lat: sangkat.label_lat, lon: sangkat.label_lon };
    let place = placeFromPin(data.sangkatShapes, label.lat, label.lon);
    if (centre) {
      const inHex = placeFromPin(data.sangkatShapes, centre.lat, centre.lon);
      if (inHex.sangkat_id === sangkat.sangkat_id) place = inHex;
    }
    const property_type = item.kind === "Shophouse" ? "shop_house" : "commercial";
    const details = {
      owner_id: null,
      transaction_type: item.deal,
      property_type,
      price_usd: item.price,
      size_m2: item.size_m2,
      ...place,
    } as const;
    const now = new Date(startedAt - i * 60_000);
    const dedupe_key = dedupeKey(details);
    const result = await db.collection<ListingDoc>("listings").updateOne(
      { dedupe_key },
      {
        $setOnInsert: {
          _id: new ObjectId(),
          ...details,
          contact: "Example only, no contact",
          title: item.kind,
          status: "active",
          locked: false,
          is_demo: true,
          created_at: now,
          updated_at: now,
        },
      },
      { upsert: true },
    );
    added += result.upsertedCount;
  }
  console.log(`Added ${added} of ${items.length} demo listings.`);
} finally {
  await client.close();
}
