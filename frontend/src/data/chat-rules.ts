/**
 * How the assistant reads a question. No AI model is involved, only these rules.
 * backend/src/chat/rules.ts is a copy made by "npm run seed:export" in backend, so change this file, not that one.
 */
export type Intent =
  | "greeting"
  | "top"
  | "compare"
  | "competitors"
  | "time"
  | "property"
  | "risks"
  | "customers"
  | "score"
  | "unknown";

export interface Wish {
  deal?: "rent" | "sale";
  type?: "Shophouse" | "Office" | "Retail";
  maxPrice?: number;
  minSize?: number;
}

export interface Understood {
  intent: Intent;
  areaIds: string[];
  category?: string;
  wish: Wish;
}

/** English words must stand alone, with an optional s. Khmer is written without spaces, so any match counts. */
const says = (question: string, words: string[]) =>
  words.some((word) =>
    /^[a-z ]+$/.test(word) ? new RegExp(`\\b${word}s?\\b`).test(question) : question.includes(word),
  );

const intentWords: [Intent, string[]][] = [
  ["top", ["highest", "best area", "which area", "where should", "top area", "rank", "ខ្ពស់ជាងគេ", "តំបន់ណា", "កន្លែងណា", "ល្អជាងគេ"]],
  ["competitors", ["competitor", "competition", "competing", "rival", "closest", "how many", "ប្រកួតប្រជែង", "គូប្រជែង"]],
  ["time", ["busy", "busier", "busiest", "time", "hour", "footfall", "people pass", "traffic", "មមាញឹក", "ម៉ោង", "ពេលណា"]],
  [
    "property",
    ["rent", "rental", "renting", "lease", "property", "properties", "space", "buy", "sale", "purchase", "listing", "price", "budget", "ជួល", "អចលនទ្រព្យ", "ទិញ", "លក់", "តម្លៃ", "ថវិកា"],
  ],
  ["risks", ["risk", "risky", "weak", "weakness", "weaknesses", "problem", "bad", "concern", "avoid", "ហានិភ័យ", "ចំណុចខ្សោយ", "បញ្ហា"]],
  ["customers", ["who live", "customer", "resident", "student", "office worker", "population", "អតិថិជន", "អ្នករស់នៅ", "សិស្ស", "ប្រជាជន"]],
  [
    "score",
    ["score", "good", "fit", "suit", "suitable", "open", "should i", "why", "strength", "strong", "demand", "access", "ពិន្ទុ", "ស័ក្តិសម", "សមស្រប", "បើក", "ហេតុអ្វី", "ចំណុចខ្លាំង", "តម្រូវការ", "ល្អ"],
  ],
  ["greeting", ["hello", "hi", "hey", "help", "good morning", "សួស្តី", "ជំរាបសួរ", "ជួយ"]],
];

const categoryWords: [string, string[]][] = [
  ["coffee", ["coffee", "cafe", "café", "ហាងកាហ្វេ", "កាហ្វេ"]],
  ["restaurant", ["restaurant", "ភោជនីយដ្ឋាន"]],
  ["pharmacy", ["pharmacy", "pharmacies", "ឱសថស្ថាន"]],
  ["minimart", ["minimart", "convenience store", "មីនីម៉ាត"]],
  ["gym", ["gym", "ក្លឹបហាត់ប្រាណ"]],
  ["salon", ["salon", "barber", "ហាងធ្វើសក់", "កាត់សក់"]],
];

const typeWords: [NonNullable<Wish["type"]>, string[]][] = [
  ["Shophouse", ["shophouse", "shop house", "ផ្ទះល្វែង"]],
  ["Office", ["office", "ការិយាល័យ"]],
  ["Retail", ["retail", "shop", "shopfront", "store", "ហាងលក់រាយ"]],
];

const amount = (digits: string | undefined, unit: string | undefined) =>
  Number((digits ?? "").replaceAll(",", "")) * (unit === "k" ? 1000 : unit === "m" ? 1_000_000 : 1);

function readWish(q: string): Wish {
  const wish: Wish = {};
  if (says(q, ["rent", "rental", "renting", "lease", "ជួល"])) wish.deal = "rent";
  else if (says(q, ["buy", "sale", "purchase", "ទិញ", "លក់"])) wish.deal = "sale";
  /* "coffee shop" names a business, not a kind of property. */
  const building = q.replace(/coffee shops?|convenience stores?/g, "");
  const type = typeWords.find(([, words]) => says(building, words))?.[0];
  if (type) wish.type = type;
  const price =
    q.match(/(?:under|below|less than|up to|at most|max|maximum|budget(?: of| is)?|ក្រោម|មិនលើស)\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m)?\b(?!\s*(?:m²|m2|sq))/) ??
    q.match(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m)?\b/);
  if (price) wish.maxPrice = amount(price[1], price[2]);
  const size = q.match(/(\d[\d,]*)\s*(?:m²|m2|sqm|sq m|square met)/);
  if (size) wish.minSize = amount(size[1], undefined);
  return wish;
}

export function understand(question: string, areas: { id: string; name: string; khmer: string }[]): Understood {
  const q = question.toLowerCase();
  const areaIds = areas.filter((a) => q.includes(a.name.toLowerCase()) || q.includes(a.khmer)).map((a) => a.id);
  const category = categoryWords.find(([, words]) => says(q, words))?.[0];
  const wish = readWish(q);
  let intent: Intent = intentWords.find(([, words]) => says(q, words))?.[0] ?? "unknown";
  const comparing = says(q, ["compare", "vs", "versus", "better", "ប្រៀបធៀប", "ល្អជាង"]);
  if (intent !== "top" && intent !== "property" && (areaIds.length > 1 || (comparing && areaIds.length === 1))) intent = "compare";
  if (intent === "unknown" && (wish.type || wish.maxPrice)) intent = "property";
  if (intent === "unknown" && (areaIds.length || category)) intent = "score";
  return { intent, areaIds, category, wish };
}

export interface Point {
  lat: number;
  lng: number;
}
export interface Candidate extends Point {
  id: string;
  deal: string;
  type: string;
  price: number;
  size: number;
}

const kmBetween = (a: Point, b: Point) =>
  Math.hypot((a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111.32;

/**
 * Picks up to three listings, cheapest first. When the user named no area and nothing nearby fits,
 * it looks in the whole city and sets `elsewhere`.
 */
export function pickListings<T extends Candidate>(
  listings: T[],
  wish: Wish,
  around: (Point & { radius: number }) | null,
  named: boolean,
): { picks: T[]; total: number; elsewhere: boolean } {
  const fits = listings
    .filter(
      (l) =>
        (!wish.deal || l.deal === wish.deal) &&
        (!wish.type || l.type === wish.type) &&
        (!wish.maxPrice || l.price <= wish.maxPrice) &&
        (!wish.minSize || l.size >= wish.minSize),
    )
    .sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
  const near = around ? fits.filter((l) => kmBetween(l, around) <= around.radius / 1000) : fits;
  const elsewhere = Boolean(around) && !near.length && !named && fits.length > 0;
  const found = elsewhere ? fits : near;
  return { picks: found.slice(0, 3), total: found.length, elsewhere };
}
