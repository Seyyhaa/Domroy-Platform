/**
 * Writes src/data/example.json: the area shown on the homepage, with real numbers and places.
 * Run it with the API on (npm start in backend), after the open data changes:
 *   node scripts/example-area.mjs
 */
import { writeFileSync } from "node:fs"

const api = process.env.API_ORIGIN ?? "http://localhost:3000"
const hexId = "8865846adbfffff" /* Stueng Mean chey */
const ask = async (path) => {
  const res = await fetch(`${api}/api/${path}`)
  if (!res.ok) throw new Error(`${path}: ${res.status}`)
  return res.json()
}

const shop = await ask(`suitability/${hexId}?type=coffee_shop&radius=1000`)
const { lat, lon } = shop.centre
const near = `lat=${lat}&lon=${lon}&radius=1000`
const [area, { sangkats }, shops, health, schools] = await Promise.all([
  ask(`analyze?${near}`), ask("sangkats"),
  ...["coffee_shop", "health_facility", "school"].map((type) => ask(`places?type=${type}&${near}&limit=2000`)),
])
const sangkat = sangkats.find((s) => s.name === shop.sangkat)
const spots = (answer) => answer.places.map((p) => [p.lat, p.lon])

writeFileSync(new URL("../src/data/example.json", import.meta.url), `${JSON.stringify({
  hex_id: hexId, name: sangkat.name, name_km: sangkat.name_km, khan: sangkat.khan, lat, lon,
  people: shop.people_within, competitors: shop.competitors, residents_per_shop: shop.residents_per_shop,
  room_score: shop.room_score, demand_score: shop.demand_score, nearest_m: shop.nearest[0].distance_m,
  health_gap: area.clinic.gap_score, school_gap: area.school.gap_score, health_places: area.clinic.facility_count, schools: area.school.facility_count,
  shops: spots(shops), facilities: [...spots(health), ...spots(schools)],
})}\n`)
