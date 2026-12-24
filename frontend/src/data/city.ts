/** Turns real coordinates into the units of the drawn map. 84 units are 1 km. */
export type Pt = { x: number; y: number }
export type LatLon = { lat: number; lon: number }
export const UNITS_PER_KM = 84
/** The part of the city a small map shows before anyone zooms. */
export const MAP_W = 900
export const MAP_H = 720

const CENTRE = { lat: 11.5625, lon: 104.906 }
/* Kilometres in one degree at this latitude. */
const KM_LAT = 110.62
const KM_LON = 109.08

export const toMap = (p: LatLon): Pt => ({
  x: MAP_W / 2 + (p.lon - CENTRE.lon) * KM_LON * UNITS_PER_KM,
  y: MAP_H / 2 - (p.lat - CENTRE.lat) * KM_LAT * UNITS_PER_KM,
})
/** Straight-line kilometres between two places in the city. */
export const km = (a: LatLon, b: LatLon) => Math.hypot((a.lat - b.lat) * KM_LAT, (a.lon - b.lon) * KM_LON)

const northWest = toMap({ lat: 11.737, lon: 104.72 })
const southEast = toMap({ lat: 11.418, lon: 105.036 })
/** The whole city in map units. People can move the map this far. */
export const CITY = { left: northWest.x, top: northWest.y, right: southEast.x, bottom: southEast.y }
