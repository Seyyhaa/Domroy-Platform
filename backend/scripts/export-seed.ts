/**
 * Writes the frontend's sample data to backend/seed, so the API and the offline app start from the same records.
 *   npm run seed:export            update the files
 *   npm run seed:export -- --check only report a difference (used by "npm run verify" in the repo root)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { analyze, areas, categories, placeOf, sampleListings } from "@/data/engine";
import { answer } from "@/data/assistant";
import { areaCenters, toLatLng } from "@/data/latlng";
import { setActiveLanguage, type Language } from "@/lib/i18n";
import { km } from "@/lib/km";

/** Questions with a fixed answer for each area and business. The API stores the answers and looks them up. */
const questions = {
  score: "Is this area a good fit?",
  competitors: "Who are the closest competitors?",
  time: "What is the busiest time?",
  risks: "What are the risks?",
  customers: "Who are the customers?",
};
const inBoth = (read: () => string) => {
  const say = (language: Language) => {
    setActiveLanguage(language);
    const text = read();
    setActiveLanguage("en");
    return text;
  };
  return { en: say("en"), km: say("km") };
};

/** Text the API fills in itself: templates, plus the words that go into them. */
const phrases = [
  "Hello! Ask me about an area, its competitors, or places to rent or buy.",
  "I don't have data for that. I can answer questions about scores, competitors, busy times, customers, properties and risks for an area.",
  "Choose a location first, or name an area such as BKK1 or Toul Kork, and ask again.",
  "{0} and {1} both score {2} for a {3}. Competitors: {4} in {0} and {5} in {1}.",
  "{0} scores {1} and {2} scores {3} for a {4}. Demand is {5} against {6}, and competitors number {7} against {8}.",
  "No property matches that. Try a higher price, another area or fewer details.",
  "Nothing in {0} matches. Matches in other areas: {1}. {2}.",
  "Properties listed inside this area: {0}. {1}.",
  "Properties that match: {0}. {1}.",
  "a month",
  "for sale",
  "Area profile",
  "Map places",
  "Street counts",
  "Property listings",
  "See the analysis",
  "See competitors",
  "Compare areas",
  "Open the marketplace",
  "Open the map",
  ...categories.map((c) => c.one),
  ...sampleListings.map((l) => l.title),
];
const missing = phrases.filter((text) => !km[text]);
if (missing.length)
  throw new Error(`No Khmer in frontend/src/lib/km.ts for: ${missing.join(" | ")}`);
const rules = readFileSync(
  new URL("../../frontend/src/data/chat-rules.ts", import.meta.url),
  "utf8",
).replaceAll("\r\n", "\n");

const image = { Shophouse: "shophouse", Office: "office", Retail: "shopfront" } as const;

const json = (rows: unknown) => `${JSON.stringify(rows, null, 2)}\n`;
const files: Record<string, string> = {
  "src/chat/rules.ts": rules.replace(
    /backend\/src\/chat\/rules\.ts is a copy.*/,
    'Copied from frontend/src/data/chat-rules.ts by "npm run seed:export". Change that file, not this one.',
  ),
  "seed/areas.json": json(
    areas.map(({ id, name, khmer, x, y }) => ({ id, name, khmer, x, y, ...areaCenters[id] })),
  ),
  "seed/listings.json": json(
    sampleListings.map((l) => ({ ...l, ...toLatLng(l), image: `/img/${image[l.type]}.jpg` })),
  ),
  "seed/area-scores.json": json(
    areas.flatMap((area) =>
      categories.map(({ id }) => {
        const { score, demand, access, room, direct, competitors } = analyze(placeOf(area), id);
        return {
          areaId: area.id,
          category: id,
          score,
          demand,
          access,
          room,
          competitors: competitors.length,
          direct,
        };
      }),
    ),
  ),
  "seed/chat.json": json({
    answers: areas.flatMap((area) =>
      categories.flatMap(({ id }) =>
        Object.entries(questions).map(([intent, question]) => ({
          areaId: area.id,
          category: id,
          intent,
          ...inBoth(() => answer(question, placeOf(area), id, sampleListings).text),
        })),
      ),
    ),
    top: categories.map(({ id }) => ({
      category: id,
      ...inBoth(() => answer("Which area scores highest?", null, id, sampleListings).text),
    })),
    phrases: Object.fromEntries(phrases.map((text) => [text, km[text]])),
  }),
};

const check = process.argv.includes("--check");
let stale = false;
for (const [name, text] of Object.entries(files)) {
  const url = new URL(`../${name}`, import.meta.url);
  if (!check) writeFileSync(url, text);
  else if (readFileSync(url, "utf8").replaceAll("\r\n", "\n") !== text) {
    stale = true;
    console.error(
      `backend/${name} no longer matches the frontend. Run "npm run seed:export" in backend.`,
    );
  }
}
if (stale) process.exit(1);
console.log(check ? "Seed files match the frontend sample data." : "Seed files written.");
