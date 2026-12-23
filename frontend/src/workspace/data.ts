import { tr } from "@/lib/i18n"
import { money, type Listing } from "@/data/engine"
import { toLatLng } from "@/data/latlng"
// Sample data only. Coordinates are approximate area centers in Phnom Penh.

export type LatLng = [number, number]
export type Radius = 500 | 1000 | 2000
export type LayerKey = "competitors" | "facilities" | "properties"

export type Area = {
  id: string
  engineId: string
  name: string
  district: string
  center: LatLng
  score: number
  reasons: string[]
}

export type Poi = {
  id: string
  kind: LayerKey
  name: string
  detail: string
  pos: LatLng
  rating?: number
  price?: string
  /** Page that opens when the pin is clicked */
  route?: string
}

export const areas: Area[] = [
  {
    id: "bkk1",
    engineId: "bkk1",
    name: "Boeung Keng Kang 1",
    district: "Chamkarmon",
    center: [11.5523, 104.9256],
    score: 82,
    reasons: ["High weekday foot traffic from offices", "Three international schools nearby", "Two main roads within 300m"],
  },
  {
    id: "daun-penh",
    engineId: "daun-penh",
    name: "Riverside",
    district: "Daun Penh",
    center: [11.5705, 104.9295],
    score: 78,
    reasons: ["Strong tourist and evening traffic", "Many hotels and guesthouses", "Parking is limited"],
  },
  {
    id: "phsar-thmei",
    engineId: "daun-penh",
    name: "Central Market",
    district: "Daun Penh",
    center: [11.5697, 104.9211],
    score: 74,
    reasons: ["Very high daytime footfall", "Dense retail competition", "Good public bus access"],
  },
  {
    id: "toul-kork",
    engineId: "toul-kork",
    name: "Toul Kork",
    district: "Toul Kork",
    center: [11.5822, 104.9004],
    score: 71,
    reasons: ["Growing residential population", "Lower rent than the center", "Universities nearby"],
  },
  {
    id: "ttp",
    engineId: "toul-tom-poung",
    name: "Toul Tom Poung",
    district: "Chamkarmon",
    center: [11.5419, 104.9178],
    score: 76,
    reasons: ["Popular with expats and tourists", "Russian Market draws daily visitors", "Narrow streets limit parking"],
  },
  {
    id: "sen-sok",
    engineId: "sen-sok",
    name: "Sen Sok",
    district: "Sen Sok",
    center: [11.6034, 104.8885],
    score: 68,
    reasons: ["New housing developments", "Large mall as an anchor", "Car-dependent area"],
  },
  {
    id: "chroy-changvar",
    engineId: "chroy-changvar",
    name: "Chroy Changvar",
    district: "Chroy Changvar",
    center: [11.5895, 104.9365],
    score: 63,
    reasons: ["Quiet riverside living", "Few direct competitors", "Fewer daily visitors"],
  },
  {
    id: "mean-chey",
    engineId: "olympic",
    name: "Stueng Meanchey",
    district: "Mean Chey",
    center: [11.5262, 104.9061],
    score: 66,
    reasons: ["Dense local residential market", "Low rent", "Heavy traffic at peak hours"],
  },
]

export const PHNOM_PENH: LatLng = [11.5664, 104.9182]

// Deterministic pseudo-random so sample POIs stay stable between renders.
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const names: Record<Exclude<LayerKey, "properties">, string[]> = {
  competitors: ["Brown Coffee", "Amazon Café", "Tube Coffee", "Starbucks", "Feel Good Café", "Café Yeji", "Costa Coffee", "Kofi", "Java Café", "Café Sentiment"],
  facilities: ["International School", "Royal Hospital", "Bus Stop", "ABA Bank", "Wat Langka", "Lucky Supermarket", "Clinic", "Public Park", "Petrol Station", "University"],
}

export function poisAround(center: LatLng, seed = 1): Poi[] {
  const rand = seeded(Math.round(center[0] * 1e5 + center[1] * 1e4) + seed)
  const out: Poi[] = []
  const counts = { competitors: 14, facilities: 12 }
  ;(Object.keys(counts) as (keyof typeof counts)[]).forEach((kind) => {
    for (let i = 0; i < counts[kind]; i++) {
      const angle = rand() * Math.PI * 2
      const dist = Math.sqrt(rand()) * 2200 // meters
      const dLat = (dist * Math.cos(angle)) / 111320
      const dLng = (dist * Math.sin(angle)) / (111320 * Math.cos((center[0] * Math.PI) / 180))
      const list = names[kind]
      const name = list[Math.floor(rand() * list.length)]
      out.push({
        id: `${kind}-${i}`,
        kind,
        name,
        pos: [center[0] + dLat, center[1] + dLng],
        detail: kind === "competitors" ? (rand() > 0.4 ? tr("Direct") : tr("Indirect")) : tr("Facility"),
        rating: kind === "competitors" ? Math.round((3.4 + rand() * 1.5) * 10) / 10 : undefined,
      })
    }
  })
  return out
}

/** Marketplace listings as map pins. Every map provider gets the same pins. */
export const listingPois = (listings: Listing[]): Poi[] =>
  listings.filter((l) => l.status !== "Draft").map((l) => {
    const { lat, lng } = toLatLng(l)
    return { id: l.id, kind: "properties", name: l.title, detail: `${l.size} m²`, pos: [lat, lng], price: money(l.price) + (l.deal === "rent" ? "/mo" : ""), route: `/marketplace/${l.id}` }
  })

export function distanceM(a: LatLng, b: LatLng) {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b[0] - a[0])
  const dLng = toRad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function formatDistance(m: number) {
  return m < 1000 ? tr("{0} m", Math.round(m / 10) * 10) : tr("{0} km", (m / 1000).toFixed(1))
}

export function nearestArea(p: LatLng) {
  return areas.reduce((best, a) => (distanceM(p, a.center) < distanceM(p, best.center) ? a : best), areas[0])
}

// Ray casting point-in-polygon for the polygon tool.
export function inPolygon(p: LatLng, poly: LatLng[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i]
    const [yj, xj] = poly[j]
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
