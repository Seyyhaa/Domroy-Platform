import { UNITS_PER_KM, type Pt } from "./geo"
import { areas } from "./engine"

/**
 * Links the illustrated map (x, y) to real coordinates.
 * Each sample area has a real center, and points near it keep their distance and direction from that center.
 * backend/src/geo.ts does the same sum, so both sides give every listing the same pin.
 */
export const areaCenters: Record<string, { lat: number; lng: number }> = {
  bkk1: { lat: 11.5523, lng: 104.9256 },
  "toul-kork": { lat: 11.5822, lng: 104.9004 },
  "chroy-changvar": { lat: 11.5895, lng: 104.9365 },
  "daun-penh": { lat: 11.5705, lng: 104.9295 },
  "toul-tom-poung": { lat: 11.5419, lng: 104.9178 },
  olympic: { lat: 11.5583, lng: 104.9118 },
  "sen-sok": { lat: 11.6034, lng: 104.8885 },
  "chbar-ampov": { lat: 11.533, lng: 104.938 },
}

const KM_PER_DEGREE = 111.32
const round = (n: number) => Math.round(n * 1e6) / 1e6

export function toLatLng(p: Pt & { areaId: string }) {
  const area = areas.find((a) => a.id === p.areaId) ?? areas[0]
  const center = areaCenters[area.id]
  return {
    lat: round(center.lat - (p.y - area.y) / UNITS_PER_KM / KM_PER_DEGREE),
    lng: round(center.lng + (p.x - area.x) / UNITS_PER_KM / (KM_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180))),
  }
}

/** Coordinates of a chosen area, point or drawn shape. */
export const placeLatLng = (p: Pt) => {
  const near = areas.reduce((best, a) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? a : best))
  return toLatLng({ x: p.x, y: p.y, areaId: near.id })
}
