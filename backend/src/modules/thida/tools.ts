import { z } from "zod";
import { hexAt } from "../../data/geo.js";
import type { Hex, OpenData } from "../../data/load.js";
import { radius } from "../../data/params.js";
import { placesFrom } from "../../data/places.js";
import { businessTypes, countsAround, summary } from "../business/service.js";
import { analyzeHex, verticals } from "../infrastructure/service.js";
import type { publicListing } from "../marketplace/service.js";
import { propertyTypes, transactionTypes, type ListingSearch } from "../marketplace/schema.js";
import type { Context } from "./context.js";
import { SELLER_TEXT } from "./evidence.js";

export type Listing = ReturnType<typeof publicListing>;
export type FindListings = (query: ListingSearch) => Promise<Listing[]>;

/** A place or listing the website can show under an answer. The website writes the text on it. */
export type Card =
  | {
      kind: "clinic" | "school" | "room" | "area";
      layer: string;
      hex_id: string;
      sangkat_id: string;
      rank?: number;
      values: number[];
    }
  | ({ kind: "listing" } & Pick<
      Listing,
      "id" | "title" | "price_usd" | "transaction_type" | "property_type" | "is_demo" | "sangkat_id"
    >);
export type Source = "open_data" | "odc" | "listings" | "demo_listings";

/** A mistake in a tool call. The model reads the message and can try again. */
class ToolError extends Error {}

const where = {
  khan: z.string().optional().describe("Khan, as it is written in the data"),
  sangkat_ids: z.array(z.string()).max(10).optional().describe("Sangkat ids such as sk-120101"),
};
const place = z
  .string()
  .describe(
    'A Sangkat id, a map_ref such as clinic-1 or m3, or "here" for the area open on the map',
  );

const inputs = {
  rank_areas: z.object({
    goal: z.string().describe('"clinic", "school" or the id of a place type with a room score'),
    ...where,
    limit: z.number().int().min(1).max(10).default(5),
  }),
  area_details: z.object({ place, radius_m: radius.default("1000") }),
  nearby_places: z.object({
    place,
    type: z.string().describe("The id of a place type"),
    radius_m: radius.default("1000"),
  }),
  search_listings: z.object({
    ...where,
    transaction_type: z.enum(transactionTypes).optional(),
    property_type: z.enum(propertyTypes).optional(),
    min_price_usd: z.number().nonnegative().optional(),
    max_price_usd: z.number().nonnegative().optional(),
    min_size_m2: z.number().nonnegative().optional(),
  }),
};
type Name = keyof typeof inputs;
const isName = (name: string): name is Name => Object.hasOwn(inputs, name);

const about: Record<Name, string> = {
  rank_areas:
    "The best hexagon of each Sangkat for a new clinic, school or shop, best first. Use it for questions inside a Khan or Sangkat, to compare Sangkats, and for shop types in the whole city.",
  area_details:
    "Everything about one area: people, gap scores, the nearest clinics and schools, how many places of each type are around, and the Open Development Cambodia facts (public schools, pupils per class, bus lines, piped water, NSSF health places, EV charging, 2013 flood area).",
  nearby_places:
    "The names and distances of the closest places of one type, and how many there are.",
  search_listings:
    "Properties for rent or sale in the Domroy marketplace. Leave out what the visitor didn't ask for.",
};

export const toolList = Object.entries(inputs).map(([name, schema]) => {
  const input_schema = z.toJSONSchema(schema, { io: "input" });
  delete input_schema.$schema;
  return {
    name,
    description: isName(name) ? about[name] : "",
    input_schema: { ...input_schema, type: "object" as const },
  };
});

const LISTED = 5;
const cut = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

/** The tools for one question. They only read, and remember which places and sources were used. */
export function createTools(
  data: OpenData,
  context: Context,
  findListings: FindListings | undefined,
  openHex: string | null,
) {
  const cards = new Map<string, Card>();
  const sources = new Set<Source>();
  for (const service of verticals) {
    for (const s of data.top5[service]) {
      const sangkat_id = data.hexById.get(s.hex_id)?.sangkat_id;
      if (!sangkat_id) continue;
      cards.set(`${service}-${s.rank}`, {
        kind: service,
        layer: service,
        hex_id: s.hex_id,
        sangkat_id,
        rank: s.rank,
        values: [s.newly_reached],
      });
    }
  }
  let made = 0;
  const show = (card: Card) => {
    const ref = `m${++made}`;
    cards.set(ref, card);
    return ref;
  };

  /** The Sangkats a question is limited to, or undefined for the whole city. */
  function limitTo(khan?: string, ids?: string[]) {
    if (khan && !context.khans.includes(khan)) {
      throw new ToolError(`Unknown Khan. Choose one of: ${context.khans.join(", ")}`);
    }
    const unknown = ids?.filter((id) => !data.sangkatById.has(id)) ?? [];
    if (unknown.length) throw new ToolError(`Unknown Sangkat id: ${cut(unknown.join(", "), 100)}`);
    if (ids?.length) return new Set(ids);
    if (!khan) return undefined;
    return new Set(data.sangkats.filter((s) => s.khan === khan).map((s) => s.sangkat_id));
  }

  function hexOf(asked: string): { hex: Hex; measured_from: string } {
    if (asked === "here") {
      const hex = openHex ? data.hexById.get(openHex) : undefined;
      if (!hex) throw new ToolError("No area is open on the map. Ask the visitor for a name.");
      return { hex, measured_from: "the area open on the visitor's map" };
    }
    const sangkat = data.sangkatById.get(asked);
    if (sangkat) {
      const [busiest] = data.hexes
        .filter((h) => h.sangkat_id === asked)
        .sort((a, b) => b.population - a.population);
      // The smallest Sangkats share a hexagon with a neighbour.
      const hex = busiest ?? data.hexById.get(hexAt(sangkat.label_lat, sangkat.label_lon));
      if (!hex) throw new ToolError("There is no hexagon for this Sangkat.");
      return {
        hex,
        measured_from: busiest
          ? "the hexagon of this Sangkat with the most people, not the whole Sangkat"
          : `the hexagon over ${sangkat.name}, a small Sangkat that shares it with neighbours`,
      };
    }
    const card = cards.get(asked);
    const id = card?.kind === "listing" ? undefined : card?.hex_id;
    const hex = id ? data.hexById.get(id) : undefined;
    if (!hex) throw new ToolError("Unknown place. Use a Sangkat id, a map_ref of an area or here.");
    return { hex, measured_from: `the hexagon of ${asked}` };
  }
  const names = (id: string) => {
    const s = data.sangkatById.get(id);
    return { sangkat: s?.name ?? id, khan: s?.khan ?? "" };
  };
  /** The first of each Sangkat in a sorted list. */
  function onePerSangkat<T extends { sangkat_id: string }>(list: T[], limit: number) {
    const seen = new Set<string>();
    return list.filter((x) => !seen.has(x.sangkat_id) && seen.add(x.sangkat_id)).slice(0, limit);
  }

  const run = {
    rank_areas({ goal, khan, sangkat_ids, limit }: z.infer<(typeof inputs)["rank_areas"]>) {
      sources.add("open_data");
      const only = limitTo(khan, sangkat_ids);
      const inside = data.hexes.filter((h) => !only || only.has(h.sangkat_id));
      const service = verticals.find((v) => v === goal);
      if (service) {
        const reach = `newly_reached_${service}` as const;
        const best = onePerSangkat(
          [...inside].sort((a, b) => b[reach] - a[reach]),
          limit,
        );
        return {
          note: "The best hexagon of each Sangkat on its own. Neighbours can reach the same people, so don't add them up. For the whole city, the Top 5 is the answer.",
          counts: service === "clinic" ? "people" : "children aged 5 to 17",
          areas: best.map((h) => ({
            map_ref: show({
              kind: service,
              layer: service,
              hex_id: h.hex_id,
              sangkat_id: h.sangkat_id,
              values: [h[reach]],
            }),
            ...names(h.sangkat_id),
            newly_within_1km: h[reach],
            gap_score: h[`gap_score_${service}`],
            distance_to_nearest_now_km: h[`nearest_${service}_km`],
          })),
        };
      }
      const type = businessTypes(data).find((t) => t.id === goal);
      if (!type) throw new ToolError("Unknown goal. Use clinic, school or a place type id.");
      if (!type.has_score) {
        throw new ToolError(`${type.name} has no room score. ${type.note ?? ""}`.trim());
      }
      const scored = inside
        .flatMap((h) => {
          const area = data.businessById.get(h.hex_id);
          if (!area) return [];
          return { sangkat_id: h.sangkat_id, ...summary(data, area, goal, "1000") };
        })
        .filter((a) => a.room_score !== null)
        .sort(
          (a, b) =>
            (b.room_score ?? 0) - (a.room_score ?? 0) ||
            (b.residents_per_shop ?? 0) - (a.residents_per_shop ?? 0) ||
            a.hex_id.localeCompare(b.hex_id),
        );
      return {
        note: "Compares areas. Not a chance of success. The real number of competitors can be higher.",
        areas: onePerSangkat(scored, limit).map((a) => ({
          map_ref: show({
            kind: "room",
            layer: goal,
            hex_id: a.hex_id,
            sangkat_id: a.sangkat_id,
            values: [a.room_score ?? 0, a.competitors],
          }),
          ...names(a.sangkat_id),
          room_score: a.room_score,
          competitors_within_1km: a.competitors,
          people_within_1km: a.people_within,
          residents_per_shop: a.residents_per_shop,
        })),
      };
    },

    area_details({ place, radius_m }: z.infer<(typeof inputs)["area_details"]>) {
      sources.add("open_data");
      const { hex, measured_from } = hexOf(place);
      const found = analyzeHex(data, hex.hex_id, radius_m);
      if (!found) throw new ToolError("There is no data for this area.");
      const odc = data.openLayers.areaByHex.get(hex.hex_id);
      if (odc) sources.add("odc");
      const service = ({ nearest, ...rest }: (typeof found)["clinic"]) => ({
        ...rest,
        nearest: nearest.slice(0, 3).map(({ name, type, distance_m }) => ({
          name: name && cut(name, 80),
          type,
          distance_m,
        })),
      });
      return {
        map_ref: show({
          kind: "area",
          layer: "clinic",
          hex_id: hex.hex_id,
          sangkat_id: hex.sangkat_id,
          values: [],
        }),
        ...names(hex.sangkat_id),
        measured_from,
        radius_m: found.radius_m,
        people_in_this_hexagon: hex.population,
        land_price_band_2011: hex.land_price_band,
        clinic: service(found.clinic),
        school: service(found.school),
        places_around: Object.fromEntries(
          countsAround(data, found.centre.lat, found.centre.lon, found.radius_m)
            .flatMap((group) => group.types)
            .filter((t) => t.count > 0)
            .map((t) => [t.id, t.count]),
        ),
        open_development_cambodia: odc && {
          piped_water_2017_pct: odc.piped_water_2017_pct,
          nearest_public_school_m: odc.nearest_public_school_m,
          nearest_insured_health_m: odc.nearest_insured_health_m,
          ...odc.radius[radius_m],
        },
      };
    },

    nearby_places({ place, type, radius_m }: z.infer<(typeof inputs)["nearby_places"]>) {
      sources.add("open_data");
      const known = data.places.typeById.get(type);
      if (!known) throw new ToolError("Unknown place type. Use an id from the list of types.");
      const { hex, measured_from } = hexOf(place);
      const area = data.areaById.get(hex.hex_id);
      if (!area) throw new ToolError("There is no data for this area.");
      const all = placesFrom(data.places, type, area.lat, area.lon);
      const isShop = data.businessById.has(hex.hex_id) && businessTypes(data).includes(known);
      return {
        map_ref: show({
          kind: "area",
          layer: isShop ? type : type === "health_facility" ? "clinic" : "school",
          hex_id: hex.hex_id,
          sangkat_id: hex.sangkat_id,
          values: [],
        }),
        ...names(hex.sangkat_id),
        measured_from,
        type: known.name,
        radius_m: Number(radius_m),
        found_within_radius: all.filter((p) => p.distance_m <= Number(radius_m)).length,
        note: "Some places are missing, closed or moved. The count of the score can be a little different.",
        closest: all.slice(0, 8).map((p) => ({
          name: cut(p.name_en ?? p.name ?? "no published name", 80),
          distance_m: p.distance_m,
          opening_hours: p.opening_hours && cut(p.opening_hours, 60),
        })),
      };
    },

    async search_listings(q: z.infer<(typeof inputs)["search_listings"]>) {
      if (!findListings) throw new ToolError("The marketplace is not available right now.");
      const only = limitTo(q.khan, q.sangkat_ids);
      const [first] = only?.size === 1 ? only : [];
      const all = await findListings({
        sangkat_id: first,
        transaction_type: q.transaction_type,
        property_type: q.property_type,
        min_price: q.min_price_usd,
        max_price: q.max_price_usd,
        min_size: q.min_size_m2,
      }).catch(() => {
        throw new ToolError("The marketplace is not available right now.");
      });
      const fits = all.filter((l) => !only || only.has(l.sangkat_id));
      if (fits.some((l) => l.is_demo)) sources.add("demo_listings");
      if (fits.some((l) => !l.is_demo)) sources.add("listings");
      return {
        found: fits.length,
        note: "Rent is for a month. Contact details are on the listing's own page.",
        listings: fits.slice(0, LISTED).map((l) => ({
          map_ref: show({
            kind: "listing",
            id: l.id,
            title: l.title,
            price_usd: l.price_usd,
            transaction_type: l.transaction_type,
            property_type: l.property_type,
            is_demo: l.is_demo,
            sangkat_id: l.sangkat_id,
          }),
          ...names(l.sangkat_id),
          transaction_type: l.transaction_type,
          property_type: l.property_type,
          price_usd: l.price_usd,
          size_m2: l.size_m2,
          is_demo: l.is_demo,
          updated: l.updated_at.slice(0, 10),
          // The contact is left out: the model doesn't need it, and it is someone's phone number.
          [SELLER_TEXT]: {
            title: cut(l.title, 100),
            description: cut(l.description, 200),
            features: l.features.map((f) => cut(f, 40)),
          },
        })),
      };
    },
  };

  return {
    cards,
    sources,
    /** Runs one call of the model. A mistake comes back as text that the model can read. */
    async call(name: string, input: unknown): Promise<{ result: unknown; failed: boolean }> {
      try {
        if (!isName(name)) throw new ToolError("Unknown tool.");
        const parsed = inputs[name].safeParse(input);
        if (!parsed.success) throw new ToolError(cut(z.prettifyError(parsed.error), 300));
        // The schema belongs to the same name as the function.
        const tool = run[name] as (input: unknown) => unknown;
        return { result: await tool(parsed.data), failed: false };
      } catch (error) {
        if (error instanceof ToolError) return { result: error.message, failed: true };
        throw error;
      }
    },
  };
}
