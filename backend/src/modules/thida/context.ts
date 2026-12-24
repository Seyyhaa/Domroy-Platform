import type { OpenData } from "../../data/load.js";
import { collect, type Row } from "./evidence.js";
import { everydayName, khanNames } from "./names.js";

/** What the status of a Top 5 site means. */
const statuses = {
  strong: "stable when 10% of the mapped places are removed",
  sensitive: "can move when the data changes a little",
  unconfirmed: "an open question about a place nearby, check first",
};

/**
 * The part of the data that is small enough to always be in front of the model: the city, the
 * Top 5, every Khan and Sangkat, the shop types and the map layers. It is the same text for every
 * question, so the provider can cache it. Details of one area come from the tools.
 */
export function buildContext(data: OpenData) {
  const { city, top5, places, openLayers } = data;
  const always = new Set<number>();
  const rows: Row[] = [];
  const row = (names: (string | undefined)[], values: unknown[]) => {
    const numbers = new Set<number>();
    values.forEach((v) => collect(v, numbers));
    rows.push({ names: names.filter((n) => n !== undefined), numbers });
    return values.join(" | ");
  };

  const general = [
    "## City",
    `Data date: ${data.meta.data_updated ?? data.meta.frozen_at.slice(0, 10)}. Area: Phnom Penh, ${data.sangkats.length} Sangkats in 12 Khans (the older boundaries), split into ${data.hexes.length} hexagons.`,
    `People: ${city.people_in_squares} (WorldPop estimate for 2025).`,
    `People who live more than 1 km from a clinic or hospital: ${city.health.beyond_1000m.count} (${city.health.beyond_1000m.pct}%).`,
    `Children aged 5 to 17 who live more than 1 km from a school: ${city.education.beyond_1000m.count} (${city.education.beyond_1000m.pct}%).`,
    "",
    "## How the scores work",
    "- Clinic and school gap score, 0 to 100: people newly within 1 km if one opened in this hexagon, compared with the hexagon that would reach the most. Clinics count all residents, schools count children aged 5 to 17. No weights.",
    "- The Top 5 is chosen together, so nobody is counted twice. It is not the five highest gap scores.",
    "- Room score for shops, 0 to 100: ranks hexagons by residents per shop within the radius. Higher means more residents for each shop. It is not a chance of success.",
    "- Distances are straight lines, not travel time. Some places are missing from open data, so real competitors can be more.",
    "- Land price band: tax value from 2011, not a market price.",
    "- Sources: WorldPop (people), OpenStreetMap and Overture Maps (places), Open Development Cambodia (Sangkats, official lists and map layers).",
    "- Not in the data: foot traffic, traffic, ratings, reviews, income, crime, weather, rent levels, market prices, capacity, opening permission, chance of success.",
    ...(["clinic", "school"] as const).flatMap((service) => [
      "",
      `## Top 5 places for a new ${service} (map_ref | Sangkat | Khan | ${service === "clinic" ? "people" : "children"} newly within 1 km | status)`,
      ...top5[service].flatMap((s) => [
        `${service}-${s.rank} | ${s.sangkat} | ${s.khan} | ${s.newly_reached} | ${s.status}: ${statuses[s.status]}`,
        `  Reasons: ${s.explanation_en.join(" ")}`,
      ]),
      `Together: ${top5[service].reduce((sum, s) => sum + s.newly_reached, 0)}`,
    ]),
    "",
    "## Open Development Cambodia layers (beside the scores, never part of them)",
    ...openLayers.layers.map(
      (l) => `${l.name} (${l.year}), ${l.features} on the map: ${l.about} ${l.limit}`,
    ),
    `City: ${openLayers.city.public_schools} public schools with ${openLayers.city.public_pupils} pupils, ${openLayers.city.primary_pupils_per_class} pupils for each primary class.`,
  ];
  collect(general.join("\n"), always);

  const totals = (ids: string[]) => {
    const all = ids.flatMap((id) => data.sangkatTotals.get(id) ?? []);
    const sum = (key: "population" | "clinic_count" | "school_count") =>
      all.reduce((n, s) => n + s[key], 0);
    return [sum("population"), sum("clinic_count"), sum("school_count")];
  };
  const khans = [...new Set(data.sangkats.map((s) => s.khan))].sort();

  const text = [
    ...general,
    "",
    "## Khans (name in the data | everyday name | Khmer | people | health places | schools)",
    ...khans.map((khan) => {
      const known = khanNames[khan];
      const ids = data.sangkats.filter((s) => s.khan === khan).map((s) => s.sangkat_id);
      const figures = totals(ids);
      row([khan, known?.name, known?.name_km], figures);
      return [khan, known?.name ?? khan, known?.name_km ?? "", ...figures].join(" | ");
    }),
    "",
    "## Sangkats (id | name in the data | everyday name | Khmer | Khan | people | health places | schools)",
    ...data.sangkats.map((s) => {
      const everyday = everydayName(s.name);
      const figures = totals([s.sangkat_id]);
      row([s.name, everyday, s.name_km], figures);
      return [s.sangkat_id, s.name, everyday ?? "", s.name_km, s.khan, ...figures].join(" | ");
    }),
    "",
    "## Place types (id | name | Khmer | places in the city | has a room score | note)",
    ...places.types.map((t) => {
      row([t.name, t.name_km], [t.places, t.note ?? ""]);
      return [t.id, t.name, t.name_km, t.places, t.has_score ? "yes" : "no", t.note ?? ""].join(
        " | ",
      );
    }),
  ].join("\n");

  return { text, always, rows, khans };
}

export type Context = ReturnType<typeof buildContext>;
