import type { Database } from "../db/open.js";
import { readSeed, type SeedChat } from "../db/seed.js";
import { distanceKm, type AreaPoint } from "../geo.js";
import type { ListingRepo } from "../listings/repo.js";
import type { Listing } from "../listings/types.js";
import { pickListings, understand, type Intent } from "./rules.js";

export type Language = "en" | "km";

export interface ChatRequest {
  message: string;
  language: Language;
  /** Business the user has selected, used when the question names none. */
  category: string;
  /** Location the user has selected, used when the question names no area. */
  context: { lat: number; lng: number; radius: number; label: string } | null;
}

export interface ChatReply {
  reply: string;
  intent: Intent;
  sources: string[];
  suggestedListingIds: string[];
  mapFocus: { lat: number; lng: number; label: string } | null;
  link: { label: string; route: string } | null;
}

interface Area extends AreaPoint {
  id: string;
  name: string;
  khmer: string;
}
interface Score {
  area_id: string;
  score: number;
  demand: number;
  competitors: number;
}

const CITY_WIDE = 1000;

/** Rule-based assistant. It only repeats stored numbers and listings, and says so when it has none. */
export class Assistant {
  private readonly phrases = readSeed<SeedChat>("chat.json").phrases;

  constructor(
    private readonly db: Database,
    private readonly listings: ListingRepo,
  ) {}

  reply({ message, language, category: selected, context }: ChatRequest): ChatReply {
    const say = (text: string, ...values: (string | number)[]) => {
      const word = (key: string) => (language === "km" ? (this.phrases[key] ?? key) : key);
      return word(text).replace(/\{(\d+)\}/g, (_, i: string) => {
        const value = values[Number(i)];
        return typeof value === "string" ? word(value) : String(value);
      });
    };
    const areas = this.db.prepare("SELECT * FROM areas ORDER BY rowid").all() as unknown as Area[];
    const { intent, areaIds, category = selected, wish } = understand(message, areas);
    const named = areaIds.flatMap((id) => areas.find((area) => area.id === id) ?? []);
    const nameOf = (area: Area) => (language === "km" ? area.khmer : area.name);
    const nearest =
      context && areas.reduce((a, b) => (distanceKm(b, context) < distanceKm(a, context) ? b : a));
    const area = named[0] ?? nearest ?? null;
    const place = named[0]
      ? { lat: named[0].lat, lng: named[0].lng, radius: CITY_WIDE, label: nameOf(named[0]) }
      : context;
    const focus = place && { lat: place.lat, lng: place.lng, label: place.label };

    const answer = (
      reply: string,
      sources: string[] = [],
      more: Partial<ChatReply> = {},
    ): ChatReply => ({
      reply,
      intent,
      sources: sources.map((source) => say(source)),
      suggestedListingIds: [],
      mapFocus: null,
      link: null,
      ...more,
    });
    const link = (label: string, route: string) => ({ link: { label: say(label), route } });
    const stored = (areaId: string, about: Intent) =>
      this.db
        .prepare(
          "SELECT en, km FROM chat_answers WHERE area_id = ? AND category = ? AND intent = ?",
        )
        .get(areaId, category, about) as Record<Language, string> | undefined;

    if (intent === "greeting") {
      return answer(say("Hello! Ask me about an area, its competitors, or places to rent or buy."));
    }

    if (intent === "top") {
      const best = this.db
        .prepare(
          `SELECT areas.* FROM area_scores JOIN areas ON areas.id = area_id
           WHERE category = ? ORDER BY score DESC, areas.rowid LIMIT 1`,
        )
        .get(category) as unknown as Area;
      return answer(stored("*", "top")?.[language] ?? "", ["Area profile", "Map places"], {
        ...link("Compare areas", "/compare"),
        mapFocus: { lat: best.lat, lng: best.lng, label: nameOf(best) },
      });
    }

    const other = named[1] ?? (named[0] && nearest && nearest.id !== named[0].id ? nearest : null);
    if (intent === "compare" && named[0] && other) {
      const scoreOf = (a: Area) => ({
        name: nameOf(a),
        ...(this.db
          .prepare("SELECT * FROM area_scores WHERE area_id = ? AND category = ?")
          .get(a.id, category) as unknown as Score),
      });
      const [a, b] = [
        scoreOf(named[1] ? named[0] : other),
        scoreOf(named[1] ? named[1] : named[0]),
      ].sort((x, y) => y.score - x.score) as [
        ReturnType<typeof scoreOf>,
        ReturnType<typeof scoreOf>,
      ];
      const business = categoryNames[category] ?? category;
      const text =
        a.score === b.score
          ? say(
              "{0} and {1} both score {2} for a {3}. Competitors: {4} in {0} and {5} in {1}.",
              a.name,
              b.name,
              a.score,
              business,
              a.competitors,
              b.competitors,
            )
          : say(
              "{0} scores {1} and {2} scores {3} for a {4}. Demand is {5} against {6}, and competitors number {7} against {8}.",
              a.name,
              a.score,
              b.name,
              b.score,
              business,
              a.demand,
              b.demand,
              a.competitors,
              b.competitors,
            );
      return answer(text, ["Area profile", "Map places"], link("Compare areas", "/compare"));
    }

    if (intent === "property") {
      const all = this.listings.search({ sort: "low", page: 1, pageSize: 10_000 }, null).items;
      const { picks, total, elsewhere } = pickListings(all, wish, place, named.length > 0);
      const list = picks
        .map(
          (l) => `${say(l.title)}, ${money(l)} ${say(l.deal === "rent" ? "a month" : "for sale")}`,
        )
        .join("; ");
      const text = !picks.length
        ? say("No property matches that. Try a higher price, another area or fewer details.")
        : elsewhere
          ? say(
              "Nothing in {0} matches. Matches in other areas: {1}. {2}.",
              place?.label ?? "",
              total,
              list,
            )
          : place
            ? say("Properties listed inside this area: {0}. {1}.", total, list)
            : say("Properties that match: {0}. {1}.", total, list);
      const first = picks[0];
      return answer(text, ["Property listings"], {
        ...link("Open the marketplace", "/marketplace"),
        suggestedListingIds: picks.map((l) => l.id),
        mapFocus:
          elsewhere || !place
            ? first
              ? { lat: first.lat, lng: first.lng, label: say(first.title) }
              : null
            : focus,
      });
    }

    if (intent === "unknown") {
      return answer(
        say(
          "I don't have data for that. I can answer questions about scores, competitors, busy times, customers, properties and risks for an area.",
        ),
      );
    }
    if (!area) {
      return answer(
        say("Choose a location first, or name an area such as BKK1 or Toul Kork, and ask again."),
        [],
        link("Open the map", "/explore"),
      );
    }

    const about = intent === "compare" ? "score" : intent;
    const sources = {
      competitors: ["Map places"],
      time: ["Street counts"],
      customers: ["Area profile"],
      risks: ["Area profile", "Map places"],
      score: ["Area profile", "Map places"],
    }[about];
    return answer(stored(area.id, about)?.[language] ?? "", sources, {
      ...(about === "competitors"
        ? link("See competitors", "/competitors")
        : link("See the analysis", "/analysis")),
      mapFocus: { lat: area.lat, lng: area.lng, label: nameOf(area) },
    });
  }
}

export const categoryNames: Record<string, string> = {
  coffee: "coffee shop",
  restaurant: "restaurant",
  pharmacy: "pharmacy",
  minimart: "minimart",
  gym: "gym",
  salon: "hair salon",
};

const money = (l: Listing) => `$${l.price.toLocaleString("en-US")}`;
