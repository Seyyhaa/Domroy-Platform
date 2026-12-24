import { useMemo } from "react"
import { getBusinessMap, getHexes, getPlaceTypes, getSangkats, useData, type HexProps, type PlaceType, type Radius, type Sangkat } from "@/lib/api"
import { tr, type Language } from "@/lib/i18n"
import { nameOf } from "@/lib/labels"
import type { Place } from "@/data/engine"
import type { Search } from "@/lib/store"
import { gapScore, isGap, type LayerId } from "./layers"

export type LatLng = [number, number]
export type LayerKey = "competitors" | "facilities" | "properties"

/** One Sangkat, with its busiest hexagon as the spot to open. */
export type Area = { id: string; name: string; khmer: string; khan: string; hex: HexProps; score: number | null }
/** One pin: a real place from open data, or a listing. */
export type Poi = { id: string; kind: LayerKey; name: string; detail: string; source: string; pos: LatLng; price?: string }

export const PHNOM_PENH: LatLng = [11.5664, 104.9182]

/** Everyday places people ask about. The API has more types, but too many pins hide the map. */
export const facilityTypes = ["health_facility", "school", "kindergarten", "university", "market", "bank"]

/** Meters per degree on the real shape of the Earth, the same as the API uses, so both count the same places. */
export function distanceM(a: LatLng, b: LatLng) {
  const angle = (((a[0] + b[0]) / 2) * Math.PI) / 180
  const lat = 111_132.95 - 559.85 * Math.cos(2 * angle) + 1.18 * Math.cos(4 * angle)
  const lon = 111_412.88 * Math.cos(angle) - 93.5 * Math.cos(3 * angle) + 0.12 * Math.cos(5 * angle)
  return Math.hypot((b[0] - a[0]) * lat, (b[1] - a[1]) * lon)
}

export const formatDistance = (m: number) => (m < 1000 ? tr("{0} m", Math.round(m / 10) * 10) : tr("{0} km", (m / 1000).toFixed(1)))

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

/** Hexagons are about 1 km wide, so a point with no center this close is outside the city. */
const REACH_M = 700
export function hexAt(hexes: HexProps[], p: LatLng) {
  const nearest = hexes.reduce<{ hex: HexProps; m: number } | null>((best, hex) => {
    const m = distanceM(p, [hex.lat, hex.lon])
    return best && best.m <= m ? best : { hex, m }
  }, null)
  return nearest && nearest.m <= REACH_M ? nearest.hex : null
}

export const placeAt = (hex: HexProps, sangkat: Sangkat | undefined, radius: Radius): Place =>
  ({ id: `hex-${hex.hex_id}`, name: sangkat?.name ?? "Phnom Penh", khmer: sangkat?.name_km, lat: hex.lat, lon: hex.lon, radius })

/** People write the same place in many ways: BKK1, Toul Kork, Tuol Kouk. */
const simple = (text: string) => text.toLowerCase()
  .replace(/toul/g, "tuol").replace(/kork/g, "kouk").replace(/boeung/g, "boeng").replace(/to?m ?p(oung|ung)/g, "tumpung").replace(/penh thmey/g, "penh thmei").replace(/sen sok/g, "saensokh")
  .replace(/boeng keng kang/g, "bkk").replace(/ ?ti muoy/g, "1").replace(/ ?ti pir/g, "2").replace(/ ?ti bei/g, "3").replace(/ ?ti buon/g, "4").replace(/[\s'-]/g, "")
export const findAreas = (areas: Area[], text: string) => {
  const q = simple(text)
  return areas.filter((a) => [a.name, a.khmer, a.khan, tr(a.khan)].some((name) => simple(name).includes(q)))
}
export const areaName = (a: { name: string; khmer?: string }, language: Language) => (language === "km" && a.khmer) || a.name

/** The real areas of the city with their score for one layer: a gap score or a type of shop. */
export function useCity(layer: LayerId) {
  const hexes = useData("hexes", getHexes)
  const sangkats = useData("sangkats", getSangkats)
  const types = useData("types", getPlaceTypes)
  const type = types.data?.place_types.find((t) => t.id === layer)
  const business = useData(type?.has_score ? `room-${layer}` : null, () => getBusinessMap(layer))

  const all = useMemo(() => hexes.data?.features.map((f) => f.properties) ?? [], [hexes.data])
  const byId = useMemo(() => new Map(all.map((h) => [h.hex_id, h])), [all])
  const sangkatOf = useMemo(() => new Map(sangkats.data?.map((s) => [s.sangkat_id, s])), [sangkats.data])
  const scores = useMemo(() => new Map<string, number | null>(isGap(layer)
    ? all.map((h) => [h.hex_id, gapScore(h, layer)])
    : business.data?.map((b) => [b.hex_id, b.room_score])), [layer, all, business.data])
  const areas = useMemo(() => {
    const busiest = new Map<string, HexProps>()
    for (const h of all) if (h.population > (busiest.get(h.sangkat_id)?.population ?? -1)) busiest.set(h.sangkat_id, h)
    return [...busiest].flatMap(([id, hex]): Area[] => {
      const s = sangkatOf.get(id)
      return s ? [{ id, name: s.name, khmer: s.name_km, khan: s.khan, hex, score: scores.get(hex.hex_id) ?? null }] : []
    }).sort((a, b) => b.hex.population - a.hex.population)
  }, [all, sangkatOf, scores])

  return { hexMap: hexes.data, hexes: all, byId, sangkatOf, scores, areas, type, types: types.data, error: hexes.error, reload: hexes.reload }
}
export type City = ReturnType<typeof useCity>

/** Areas opened before, for the sidebar. */
export function recentAreas(city: City, recent: Search[]): Area[] {
  const found = recent.flatMap((r): Area[] => {
    const hex = r.place && hexAt(city.hexes, [r.place.lat, r.place.lon])
    const s = hex && city.sangkatOf.get(hex.sangkat_id)
    return s ? [{ id: hex.hex_id, name: s.name, khmer: s.name_km, khan: s.khan, hex, score: city.scores.get(hex.hex_id) ?? null }] : []
  })
  /* Two spots in one Sangkat would look the same in the list, so only the latest shows. */
  return found.filter((a, i) => found.findIndex((b) => b.name === a.name) === i).slice(0, 4)
}

/** What a score is about, such as "Score for: Coffee shop, out of 100". */
export function scoreTitle(layer: LayerId, type: PlaceType | undefined, language: Language) {
  if (layer === "clinic") return tr("Healthcare gap, out of 100")
  if (layer === "school") return tr("Education gap, out of 100")
  return tr("Score for: {0}, out of 100", type ? nameOf(type, language) : "")
}
