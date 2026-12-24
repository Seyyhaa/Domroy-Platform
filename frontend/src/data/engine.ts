/**
 * Puts the open data of one location together for the analysis, competitors, compare and report screens.
 * Every figure comes from the API. Scores are only read, never calculated here, and a figure without a source stays null.
 */
import {
  getAnalysis, getAround, getBusiness, getListings, getPlaces, getPlaceTypes, useData,
  type BusinessDetail, type Listing, type MapPlace, type PlaceType, type Radius,
} from "@/lib/api"
import { getLanguage, tr } from "@/lib/i18n"
import { count, listingPrice, listingTitle, nameOf } from "@/lib/labels"
import areaList from "./areas.json"
import { km, type LatLon } from "./city"

export type Area = LatLon & { id: string; name: string; khmer: string; sangkat_id: string }
export type Place = LatLon & { id: string; name: string; khmer?: string; radius: Radius }
/** The id of a place type in the API, such as "coffee_shop". */
export type CategoryId = string
export type Competitor = MapPlace & { label: string; direct: boolean; typeName: string }
export type FacilityKind = "School" | "Bank" | "Market" | "Clinic" | "Bus stop"

/** Eight well-known areas, each measured from the middle of one Sangkat. The build checks them against the open data. */
export const areas: Area[] = areaList
export const areaById = (id: string) => areas.find((a) => a.id === id)
export const placeOf = (a: Area, radius: Radius = 1000): Place => ({ id: a.id, name: a.name, khmer: a.khmer, lat: a.lat, lon: a.lon, radius })

/** Kinds of shop that sell something close to the chosen one. They count as indirect competitors. */
const similar: Record<string, string[]> = {
  coffee_shop: ["bakery", "dessert_shop", "drinks_shop"], bakery: ["coffee_shop", "dessert_shop"], dessert_shop: ["bakery", "coffee_shop", "drinks_shop"], drinks_shop: ["coffee_shop", "dessert_shop"],
  restaurant: ["bar"], bar: ["restaurant", "karaoke"], karaoke: ["bar"],
  convenience_store: ["supermarket", "market"], supermarket: ["convenience_store", "market"], fresh_food_shop: ["market", "supermarket"],
  clothing_store: ["shoes_and_accessories"], shoes_and_accessories: ["clothing_store"], phone_shop: ["electronics_store"], electronics_store: ["phone_shop"],
  pharmacy: ["beauty_products"], hair_and_beauty_salon: ["spa_and_massage"], spa_and_massage: ["hair_and_beauty_salon"], gym: ["sports_ground"],
  car_repair: ["motorcycle_shop", "car_wash"], bank: ["money_services", "atm"], money_services: ["bank"],
}
const facilityTypes: [FacilityKind, string][] = [["School", "school"], ["Bank", "bank"], ["Market", "market"], ["Clinic", "health_facility"], ["Bus stop", "bus_stop"]]

/** Keeps an answer until the page is reloaded, because several screens ask for the same one. A failed request is asked again. */
const answers = new Map<string, Promise<unknown>>()
function once<T>(key: string, ask: () => Promise<T>): Promise<T> {
  const known = answers.get(key) as Promise<T> | undefined
  if (known) return known
  const answer = ask()
  answers.set(key, answer)
  answer.catch(() => answers.delete(key))
  return answer
}
const spot = (p: Place) => `${p.lat},${p.lon}`
const near = (p: Place, radius: Radius) => once(`near ${spot(p)} ${radius}`, () => getAnalysis(p, radius))
const placeTypes = () => once("types", getPlaceTypes)
const business = async (p: Place, category: CategoryId): Promise<BusinessDetail> => {
  const { hex_id } = await near(p, p.radius)
  return once(`business ${hex_id} ${category} ${p.radius}`, () => getBusiness(hex_id, category, p.radius))
}

export const typeName = (t: { name: string; name_km?: string }) => nameOf(t, getLanguage())
/** For the middle of an English sentence. */
const small = (name: string) => (getLanguage() === "km" ? name : name.charAt(0).toLowerCase() + name.slice(1))

const verdictOf = (score: number | null) =>
  score === null ? tr("No score") : score >= 75 ? tr("Plenty of room") : score >= 50 ? tr("More room than most areas") : score >= 25 ? tr("Less room than most areas") : tr("Crowded")

async function load(place: Place, category: CategoryId, budget?: number) {
  const { place_types } = await placeTypes()
  const type: PlaceType = place_types.find((t) => t.id === category) ?? { id: category, name: category, has_score: false }
  const others = (similar[category] ?? []).filter((id) => place_types.some((t) => t.id === id))
  const [detail, rings, shops, around, all] = await Promise.all([
    business(place, category),
    Promise.all(([500, 1000, 2000] as const).map((r) => near(place, r))),
    once(`shops ${category} ${spot(place)} ${place.radius}`, () => getPlaces([category, ...others], place, place.radius)),
    once(`around ${spot(place)} ${place.radius}`, () => getAround(place, place.radius)),
    /* Listings need the database. Without it the rest of the analysis still works. */
    getListings().catch(() => null),
  ])
  const here = rings[[500, 1000, 2000].indexOf(place.radius)]
  const names = new Map(place_types.map((t) => [t.id, typeName(t)]))
  const competitors: Competitor[] = shops.places
    .map((s) => ({ ...s, label: s.name ?? s.name_en ?? tr("No published name"), direct: s.type === category, typeName: names.get(s.type) ?? s.type }))
    .sort((a, b) => a.distance_m - b.distance_m)
  const direct = competitors.filter((s) => s.direct).length
  const found = new Map(around.flatMap((g) => g.types).map((t) => [t.id, t.count]))
  const counts = facilityTypes.map(([kind, id]) => ({ kind, count: found.get(id) ?? 0 }))
  const amount = (kind: FacilityKind) => counts.find((c) => c.kind === kind)?.count ?? 0

  const properties = all?.filter((l) => km(l, place) <= place.radius / 1000) ?? []
  const affordable = budget ? properties.filter((l) => l.transaction_type === "rent" && l.price_usd <= budget) : properties
  const room = detail.room_score, demand = detail.demand_score
  const people = [
    { group: tr("Residents"), value: here.clinic.people_within },
    { group: tr("Children aged 5 to 17"), value: here.school.people_within },
  ]
  const rows = rings.map((r) => ({ radius: r.radius_m, people: r.clinic.people_within }))

  const strengths: string[] = [], weaknesses: string[] = []
  const add = (good: boolean, text: string) => (good ? strengths : weaknesses).push(text)
  if (demand !== null) add(demand >= 50, tr("{0} people live inside the area. That is more than in {1}% of the areas.", count(detail.people_within), demand))
  if (room !== null && detail.residents_per_shop !== null) add(room >= 50, tr("{0} residents per shop, counting yours. That is more room than in {1}% of the areas.", count(detail.residents_per_shop), room))
  add(amount("Bus stop") > 0, amount("Bus stop") > 0 ? tr("Bus stops inside the area: {0}.", amount("Bus stop")) : tr("The open data has no bus stop inside the area."))
  if (amount("School") > 0) strengths.push(tr("Schools inside the area: {0}.", amount("School")))
  if (detail.room_steady === false) weaknesses.push(tr("The room score changes by more than 10 points when less certain shops are counted too."))
  if (all) {
    if (!properties.length) weaknesses.push(tr("No property is listed inside this area right now."))
    else if (budget) add(affordable.length > 0, affordable.length ? tr("Rentals that fit your budget of {0} a month: {1}.", money(budget), affordable.length) : tr("No rental fits a budget of {0} a month.", money(budget)))
  }
  if (!weaknesses.length) weaknesses.push(tr("Some places are missing from the open data, so the real number can be higher."))

  const name = typeName(type)
  return {
    place, type, name, one: small(name), budget, demand, room, score: room, detail, competitors, direct, rows, counts, properties, affordable, people, strengths, weaknesses,
    /** False when the listings can't be loaded, which is not the same as having none. */
    listed: all !== null,
    /** The closest shops only, because the API sends at most 2,000 of each kind. */
    cut: shops.total > shops.places.length,
    verdict: verdictOf(room),
    reasons: [
      tr("{0} people live inside the area", count(detail.people_within)),
      detail.residents_per_shop === null ? tr("There is no room score for this business type here") : tr("{0} residents for each shop, counting yours", count(detail.residents_per_shop)),
      tr("{0} competitors inside the area, {1} of them direct", count(competitors.length), count(direct)),
    ],
  }
}
export type Analysis = Awaited<ReturnType<typeof load>>

type Question = { place: Place; category: CategoryId; budget?: number }
const keyOf = (q: Question) => [q.place.id, spot(q.place), q.place.radius, q.category, q.budget ?? ""].join(" ")
export const useAnalysis = (q: Question | null | undefined) => useData(q ? keyOf(q) : null, () => load(q!.place, q!.category, q!.budget))
export const useAnalyses = (list: Question[]) => useData(list.length ? list.map(keyOf).join("|") : null, () => Promise.all(list.map((q) => load(q.place, q.category, q.budget))))
export const loadAnalysis = (q: Question) => load(q.place, q.category, q.budget)

/** Only the room score, for lists. Null while it loads and where there is none. */
export function useScores(list: Question[]) {
  const { data, loading } = useData(list.length ? `scores ${list.map(keyOf).join("|")}` : null, () => Promise.all(list.map((q) => business(q.place, q.category).then((b) => b.room_score, () => null))))
  return (i: number) => (loading ? "..." : data?.[i] ?? "–")
}
export const usePlaceTypes = () => useData("place-types", placeTypes)

export const radiusLabel = (place: Pick<Place, "radius">) => (place.radius < 1000 ? tr("{0} m radius", place.radius) : tr("{0} km radius", place.radius / 1000))

/** Name of an area or a chosen point in the current language. */
export function localName(p: { name: string; khmer?: string }): string {
  if (getLanguage() === "km" && p.khmer) return p.khmer
  const point = p.name.match(/^Point near (.+)$/)?.[1]
  if (!point) return tr(p.name)
  return tr("Point near {0}", localName(areas.find((a) => a.name === point) ?? { name: point }))
}
/** Reports are named after a business and a place. Copies keep a "(copy)" ending. */
export const reportTitle = (r: { title: string; place: Place; type: { name: string; name_km?: string } }) =>
  tr("{0} in {1}", typeName(r.type), localName(r.place)) + ` ${tr("(copy)")}`.repeat(r.title.split(" (copy)").length - 1)

export const sources = [
  { name: "WorldPop", detail: "Residents and children, 2025 estimate" },
  { name: "OpenStreetMap and Overture Maps", detail: "Shops, schools, banks, markets, clinics and bus stops" },
  { name: "Open Development Cambodia", detail: "Official health and school lists, and the Sangkats" },
  { name: "Domroy marketplace", detail: "Property listings. Examples are marked \"Demo data\"" },
]
export const sourceNote = () => tr("People and scores are measured from the centre of the closest hexagon, in a straight line. The room score uses the data frozen on 23 December, so its shop count can be lower than the list. No open data has ratings, traffic or visitor numbers.")
/** Which maps a place comes from, in short. */
export const sourceOf = (p: Pick<MapPlace, "sources">) =>
  [...new Set(p.sources.map((s) => (/OpenStreetMap/i.test(s) ? "OSM" : /Overture/i.test(s) ? "Overture" : /Development/i.test(s) ? "ODC" : s)))].join(", ")
export const money = (n: number) => `$${count(n)}`
/** The price as text, always with a mark on invented listings. */
export const listingLine = (l: Listing) => ({ title: listingTitle(l), price: listingPrice(l) + (l.is_demo ? ` (${tr("Demo data")})` : "") })
