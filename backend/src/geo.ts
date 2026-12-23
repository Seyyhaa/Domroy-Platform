/** Same sum as frontend/src/data/latlng.ts. 84 units on the illustrated map are about 1 km. */
const UNITS_PER_KM = 84;
const KM_PER_DEGREE = 111.32;
export const MAP_WIDTH = 900;
export const MAP_HEIGHT = 720;

export interface AreaPoint {
  x: number;
  y: number;
  lat: number;
  lng: number;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function toLatLng(point: { x: number; y: number }, area: AreaPoint) {
  const lngScale = KM_PER_DEGREE * Math.cos((area.lat * Math.PI) / 180);
  return {
    lat: round(area.lat - (point.y - area.y) / UNITS_PER_KM / KM_PER_DEGREE),
    lng: round(area.lng + (point.x - area.x) / UNITS_PER_KM / lngScale),
  };
}

export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const x = (a.lng - b.lng) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(x, a.lat - b.lat) * KM_PER_DEGREE;
}
