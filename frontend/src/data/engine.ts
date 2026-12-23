/**
 * Sample data engine. Every number in Domroy comes from here, so pages always agree.
 * All places, listings and measures are made up. Replace this file with real API calls later.
 */
import { getLanguage, tr } from "@/lib/i18n"
import { centerOf, inPolygon, isWater, km, onMap, polygonKm2, type Pt } from "./geo"

export type CategoryId = "coffee" | "restaurant" | "pharmacy" | "minimart" | "gym" | "salon"
type Profile = { homes: number; offices: number; students: number; visitors: number }
export type Area = Pt & Profile & { id: string; name: string; khmer: string; access: number }
export type Place = Pt & { id: string; name: string; khmer?: string; radius: number; polygon?: Pt[] }
export type Shop = Pt & { id: string; name: string; type: string; direct: boolean; rating: number; category: CategoryId }
export type Facility = Pt & { id: string; name: string; kind: FacilityKind }
export type FacilityKind = "School" | "Office" | "Market" | "Clinic" | "Bus stop"
export const propertyTypes = ["Shophouse", "Office", "Retail"] as const
export type PropertyType = (typeof propertyTypes)[number]
export type Listing = Pt & {
  id: string; title: string; type: PropertyType; deal: "rent" | "sale"; price: number; size: number
  areaId: string; verified: boolean; features: string[]; description: string; agent: string
  photos?: string[]; mine?: boolean; status?: "Published" | "Draft"
  /** Only on listings from the API */
  imageUrl?: string; isDemo?: boolean
  /** The API has not stored the latest change yet */
  unsynced?: boolean
}

const area = (id: string, name: string, khmer: string, x: number, y: number, homes: number, offices: number, students: number, visitors: number, access: number): Area =>
  ({ id, name, khmer, x, y, homes, offices, students, visitors, access })
export const areas: Area[] = [
  area("bkk1", "BKK1", "បឹងកេងកង ១", 455, 465, 82, 94, 80, 92, 84),
  area("toul-kork", "Toul Kork", "ទួលគោក", 320, 235, 84, 74, 84, 62, 74),
  area("chroy-changvar", "Chroy Changvar", "ជ្រោយចង្វារ", 618, 125, 60, 42, 44, 66, 58),
  area("daun-penh", "Daun Penh", "ដូនពេញ", 505, 300, 60, 84, 60, 96, 86),
  area("toul-tom-poung", "Toul Tom Poung", "ទួលទំពូង", 385, 590, 88, 60, 72, 84, 74),
  area("olympic", "Olympic", "អូឡាំពិក", 320, 400, 88, 66, 76, 70, 82),
  area("sen-sok", "Sen Sok", "សែនសុខ", 130, 130, 82, 48, 66, 38, 62),
  area("chbar-ampov", "Chbar Ampov", "ច្បារអំពៅ", 690, 600, 78, 36, 56, 38, 54),
]
export const areaById = (id: string) => areas.find((a) => a.id === id)

export const categories: { id: CategoryId; name: string; one: string; many: string; weights: [number, number, number, number]; share: number; types: [string, string, string, string]; nouns: string[] }[] = [
  { id: "coffee", name: "Coffee shop", one: "coffee shop", many: "coffee shops", weights: [0.1, 0.4, 0.25, 0.25], share: 0.42, types: ["Coffee shop", "Bakery cafe", "Bubble tea", "Juice bar"], nouns: ["Coffee", "Cafe", "Roasters", "Brew"] },
  { id: "restaurant", name: "Restaurant", one: "restaurant", many: "restaurants", weights: [0.3, 0.3, 0.1, 0.3], share: 0.5, types: ["Khmer restaurant", "Noodle shop", "Street food", "Bar and grill"], nouns: ["Kitchen", "Table", "Noodle House", "Grill"] },
  { id: "pharmacy", name: "Pharmacy", one: "pharmacy", many: "pharmacies", weights: [0.6, 0.15, 0.1, 0.15], share: 0.22, types: ["Pharmacy", "Pharmacy and clinic", "Health shop", "Beauty store"], nouns: ["Pharmacy", "Care", "Health"] },
  { id: "minimart", name: "Minimart", one: "minimart", many: "minimarts", weights: [0.55, 0.2, 0.15, 0.1], share: 0.3, types: ["Minimart", "Convenience store", "Grocery", "Market stall"], nouns: ["Mart", "Store", "Grocery"] },
  { id: "gym", name: "Gym", one: "gym", many: "gyms", weights: [0.4, 0.4, 0.2, 0], share: 0.13, types: ["Gym", "Fitness studio", "Yoga studio", "Sports club"], nouns: ["Fitness", "Gym", "Studio"] },
  { id: "salon", name: "Hair salon", one: "hair salon", many: "hair salons", weights: [0.5, 0.25, 0.15, 0.1], share: 0.28, types: ["Hair salon", "Barber", "Nail salon", "Spa"], nouns: ["Salon", "Hair", "Barbers"] },
]
export const categoryById = (id: CategoryId) => categories.find((c) => c.id === id)!

/* Repeatable random numbers, so the sample city is the same on every visit. */
function random(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function scatter(rand: () => number, a: Pt): Pt {
  for (let i = 0; i < 40; i++) {
    const r = 12 + 128 * rand() ** 0.75, t = rand() * Math.PI * 2
    const q = { x: Math.round(a.x + r * Math.cos(t)), y: Math.round(a.y + r * Math.sin(t)) }
    if (onMap(q) && !isWater(q, 6)) return q
  }
  return { x: a.x, y: a.y }
}
const demandOf = (q: Profile, id: CategoryId) => {
  const [homes, offices, students, visitors] = categoryById(id).weights
  return q.homes * homes + q.offices * offices + q.students * students + q.visitors * visitors
}

const firstNames = ["Lotus", "Jasmine", "Golden", "Little", "Corner", "Morning", "Palm", "Sunny", "Blue Door", "Mango", "Garden", "Moon", "Rumdul", "Red Lantern", "Old Town", "River", "Lucky", "Green Leaf"]
export const shops: Shop[] = categories.flatMap((c) => areas.flatMap((a) => {
  const rand = random(`${c.id}/${a.id}`)
  return Array.from({ length: Math.round(demandOf(a, c.id) * c.share) }, (_, i) => {
    const t = rand() < 0.68 ? (rand() < 0.7 ? 0 : 1) : (rand() < 0.6 ? 2 : 3)
    return {
      ...scatter(rand, a), id: `${c.id}-${a.id}-${i}`, category: c.id, type: c.types[t], direct: t < 2,
      name: `${firstNames[Math.floor(rand() * firstNames.length)]} ${c.nouns[Math.floor(rand() * c.nouns.length)]}`,
      rating: Math.round((3.3 + rand() * 1.6) * 10) / 10,
    }
  })
}))
const facilityMix: [FacilityKind, keyof Profile, number][] = [["School", "students", 11], ["Office", "offices", 9], ["Market", "homes", 34], ["Clinic", "homes", 22], ["Bus stop", "visitors", 14]]
export const facilities: Facility[] = areas.flatMap((a) => facilityMix.flatMap(([kind, key, per]) => {
  const rand = random(`${kind}/${a.id}`)
  return Array.from({ length: Math.max(1, Math.round(a[key] / per)) }, (_, i) => ({ ...scatter(rand, a), id: `${kind}-${a.id}-${i}`, kind, name: `${a.name} ${kind.toLowerCase()} ${i + 1}` }))
}))

const listing = (id: string, title: string, type: PropertyType, deal: "rent" | "sale", price: number, size: number, areaId: string, dx: number, dy: number, verified: boolean, features: string[], agent: string): Listing => {
  const a = areaById(areaId)!
  return { id, title, type, deal, price, size, areaId, x: a.x + dx, y: a.y + dy, verified, features, agent, description: tr("{0} in {1}, {2} m², close to the main road. Suits a business that needs street access and a flexible layout.", title, a.name, size) }
}
export const sampleListings: Listing[] = [
  listing("p1", "Corner shophouse", "Shophouse", "rent", 1800, 96, "bkk1", 34, -26, true, ["Two street fronts", "Three floors", "Parking for motorbikes", "Three-phase power"], "Sample Agent A"),
  listing("p2", "Third-floor office", "Office", "rent", 1250, 140, "toul-kork", -30, 22, true, ["Lift", "Meeting room", "Backup power", "Car parking"], "Sample Agent B"),
  listing("p3", "Riverside retail unit", "Retail", "sale", 165000, 110, "chroy-changvar", 26, 34, false, ["River view", "Wide glass front", "Car parking"], "Sample Agent C"),
  listing("p4", "Ground-floor cafe space", "Retail", "rent", 1400, 78, "bkk1", -44, 30, true, ["Kitchen ready", "Outdoor seating", "Air conditioning"], "Sample Agent A"),
  listing("p5", "Small shop near the market", "Retail", "rent", 650, 42, "toul-tom-poung", 22, -20, true, ["Busy street", "Roller shutter", "Storage room"], "Sample Agent B"),
  listing("p6", "Renovated shophouse", "Shophouse", "sale", 320000, 150, "daun-penh", -36, 18, true, ["Four floors", "Balconies", "New wiring"], "Sample Agent C"),
  listing("p7", "Open-plan office", "Office", "rent", 2100, 210, "bkk1", 14, 52, true, ["Lift", "Reception area", "Backup power", "Car parking"], "Sample Agent A"),
  listing("p8", "Family shophouse", "Shophouse", "rent", 700, 88, "sen-sok", 32, 20, false, ["Two floors", "Car parking", "Quiet street"], "Sample Agent B"),
  listing("p9", "Stadium-side retail unit", "Retail", "rent", 980, 64, "olympic", 38, -18, true, ["Wide glass front", "Bus stop nearby", "Air conditioning"], "Sample Agent C"),
  listing("p10", "Shophouse by the bridge", "Shophouse", "rent", 560, 92, "chbar-ampov", -20, -26, false, ["Two floors", "Motorbike parking"], "Sample Agent B"),
  listing("p11", "Serviced office suite", "Office", "rent", 890, 60, "daun-penh", -58, -34, true, ["Furnished", "Lift", "Internet included"], "Sample Agent A"),
  listing("p12", "School-street shop", "Retail", "rent", 820, 55, "toul-kork", 40, -30, true, ["Three schools nearby", "Roller shutter"], "Sample Agent C"),
  listing("p13", "Garden shophouse", "Shophouse", "sale", 245000, 132, "toul-tom-poung", -38, 24, true, ["Three floors", "Garden", "Rooftop"], "Sample Agent A"),
  listing("p14", "New-build office floor", "Office", "sale", 410000, 260, "chroy-changvar", -34, -12, true, ["Lift", "River view", "Car parking"], "Sample Agent B"),
]

export const placeOf = (a: Area, radius = 1000): Place => ({ id: a.id, name: a.name, khmer: a.khmer, x: a.x, y: a.y, radius })
export function pointPlace(q: Pt, radius: number): Place {
  const near = areas.reduce((m, a) => (km(a, q) < km(m, q) ? a : m))
  const x = Math.round(q.x), y = Math.round(q.y)
  return { id: `at-${x}-${y}`, name: `Point near ${near.name}`, x, y, radius }
}
export function polygonPlace(polygon: Pt[]): Place {
  const c = centerOf(polygon)
  const near = areas.reduce((m, a) => (km(a, c) < km(m, c) ? a : m))
  return { ...c, id: `shape-${c.x}-${c.y}-${polygon.length}`, name: `Drawn area near ${near.name}`, polygon, radius: Math.round(Math.sqrt(polygonKm2(polygon) / Math.PI) * 1000) }
}
export const inside = (q: Pt, place: Place) => (place.polygon ? inPolygon(q, place.polygon) : km(q, place) <= place.radius / 1000)
export const radiusLabel = (place: Pick<Place, "radius" | "polygon">) =>
  place.polygon ? tr("{0} km² drawn area", (Math.PI * (place.radius / 1000) ** 2).toFixed(1))
    : place.radius < 1000 ? tr("{0} m radius", place.radius) : tr("{0} km radius", place.radius / 1000)

/** Name of an area, chosen point or listing in the current language. */
export function localName(p: { name: string; khmer?: string }): string {
  if (getLanguage() === "km" && p.khmer) return p.khmer
  const [, kind, near] = p.name.match(/^(Point|Drawn area) near (.+)$/) ?? []
  if (!kind) return tr(p.name)
  const area = localName(areas.find((a) => a.name === near) ?? { name: near })
  return kind === "Point" ? tr("Point near {0}", area) : tr("Drawn area near {0}", area)
}
/** Reports are named after a business and a place. Copies keep a "(copy)" ending. */
export function reportTitle(r: { title: string; place: Place; category: CategoryId }) {
  const base = [categoryById(r.category).name, "in", r.place.name].join(" ")
  const copies = r.title.split(" (copy)").length - 1
  if (r.title.replaceAll(" (copy)", "") !== base) return r.title
  return tr("{0} in {1}", categoryById(r.category).name, localName(r.place)) + ` ${tr("(copy)")}`.repeat(copies)
}
export const listingText = (l: Listing) => (l.mine || l.isDemo === false ? l.description : tr("{0} in {1}, {2} m², close to the main road. Suits a business that needs street access and a flexible layout.", l.title, localName(areaById(l.areaId)!), l.size))

function profileAt(q: Pt) {
  const keys = ["homes", "offices", "students", "visitors", "access"] as const
  const out = { homes: 0, offices: 0, students: 0, visitors: 0, access: 0 }
  let total = 0
  for (const a of areas) {
    const w = 1 / (((a.x - q.x) ** 2 + (a.y - q.y) ** 2) + 300) ** 1.5
    total += w
    for (const k of keys) out[k] += a[k] * w
  }
  for (const k of keys) out[k] /= total
  return out
}

const hours = ["6am", "8am", "10am", "12pm", "2pm", "4pm", "6pm", "8pm"]
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export type Analysis = ReturnType<typeof analyze>
export function analyze(place: Place, category: CategoryId, budget?: number, listings: Listing[] = sampleListings) {
  const c = categoryById(category)
  const profile = profileAt(place)
  const demand = Math.round(demandOf(profile, category))
  const access = Math.round(profile.access)
  const competitors = shops.filter((s) => s.category === category && inside(s, place))
    .map((s) => ({ ...s, meters: Math.round((km(s, place) * 1000) / 10) * 10 })).sort((a, b) => a.meters - b.meters)
  const direct = competitors.filter((s) => s.direct).length
  const km2 = Math.PI * (place.radius / 1000) ** 2
  const load = (direct + (competitors.length - direct) * 0.5) / (km2 * demand * c.share)
  const room = Math.round(clamp(104 - load * 110 - Math.min(30, (competitors.length / km2) * 1.6), 15, 96))
  const score = Math.round((demand + access + room) / 3)
  const footfall = hours.map((hour, i) => {
    const mix = [0.3, 0.95, 0.35, 0.9, 0.35, 0.45, 0.6, 0.2][i] * profile.offices + [0.1, 0.1, 0.4, 0.5, 0.4, 0.5, 0.8, 0.75][i] * profile.visitors + [0.35, 0.4, 0.2, 0.15, 0.15, 0.3, 0.45, 0.25][i] * profile.homes
    return { hour, people: Math.round((mix * 3.9) / 10) * 10 }
  })
  const peak = footfall.reduce((m, f) => (f.people > m.people ? f : m))
  const nearby = facilities.filter((f) => inside(f, place))
  const counts = facilityMix.map(([kind]) => ({ kind, count: nearby.filter((f) => f.kind === kind).length }))
  const count = (k: FacilityKind) => counts.find((f) => f.kind === k)!.count
  const properties = listings.filter((l) => l.status !== "Draft" && inside(l, place))
  const affordable = budget ? properties.filter((l) => l.deal === "rent" && l.price <= budget) : properties
  const people = [
    { group: tr("Residents"), value: Math.round(profile.homes) }, { group: tr("Office workers"), value: Math.round(profile.offices) },
    { group: tr("Students"), value: Math.round(profile.students) }, { group: tr("Visitors"), value: Math.round(profile.visitors) },
  ]
  const top = people.reduce((m, g) => (g.value > m.value ? g : m))
  const buses = count("Bus stop"), rivals = competitors.length

  const strengths: string[] = [], weaknesses: string[] = []
  if (demand >= 70) strengths.push(tr("Demand scores {0}, led by {1}.", demand, top.group.toLowerCase()))
  else weaknesses.push(tr("Demand scores only {0}, so growth may be slow.", demand))
  if (access >= 72) strengths.push(tr("Easy to reach, with an access score of {0}. Bus stops inside the area: {1}.", access, buses))
  else weaknesses.push(tr("Harder to reach, with an access score of {0}.", access))
  if (room >= 70) strengths.push(tr("Room for a new {0}. Competitors inside the area: {1}.", c.one, rivals))
  else weaknesses.push(tr("Crowded market. Competitors inside the area: {0}, direct: {1}.", rivals, direct))
  if (count("School") + count("Office") >= 6) strengths.push(tr("{0} schools and {1} offices bring people on weekdays.", count("School"), count("Office")))
  if (!properties.length) weaknesses.push(tr("No property is listed inside this area right now."))
  else if (budget && !affordable.length) weaknesses.push(tr("No rental fits a budget of {0} a month.", money(budget)))
  else if (budget) strengths.push(tr("Rentals that fit your budget of {0} a month: {1}.", money(budget), affordable.length))
  if (!weaknesses.length) weaknesses.push(tr("{0} competitors already serve this area, so you need a clear difference.", rivals))

  return {
    place, category: c, budget, demand, access, room, score, competitors, direct, footfall, peak, facilities: nearby, counts, properties, affordable, people, strengths, weaknesses,
    verdict: score >= 75 ? tr("Strong fit") : score >= 65 ? tr("Good fit with some risks") : score >= 55 ? tr("Possible, check the risks") : tr("Weak fit"),
    reasons: [
      demand >= 80 ? tr("Demand is strong at {0}, led by {1}", demand, top.group.toLowerCase()) : demand >= 65 ? tr("Demand is steady at {0}, led by {1}", demand, top.group.toLowerCase()) : tr("Demand is low at {0}, led by {1}", demand, top.group.toLowerCase()),
      tr("Access scores {0}, and streets are busiest at {1}", access, peak.hour),
      tr("{0} {1} inside the area, {2} direct", rivals, rivals === 1 ? c.one : c.many, direct),
    ],
  }
}

export const sources = [
  { name: "Street counts", detail: "People passing per hour on a weekday" },
  { name: "Map places", detail: "Shops, schools, offices, markets, clinics and bus stops" },
  { name: "Property listings", detail: "Listings in the Domroy marketplace" },
  { name: "Area profile", detail: "Residents, office workers, students and visitors, scored 0 to 100" },
]
export const money = (n: number) => `$${n.toLocaleString("en-US")}`
export const priceOf = (l: Pick<Listing, "price" | "deal">) => ({ price: money(l.price), per: l.deal === "rent" ? tr("a month") : tr("for sale") })
