/**
 * Runs before every start and build.
 * 1. Copies the frozen open data into public/data, so the map still works when the API is down.
 * 2. Writes the city border, rivers and roads of the small maps, from the frozen open data.
 * 3. Stops the build when a number written on a page (src/data/facts.json) is not in the frozen data.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "../..")
const from = (...parts) => path.join(root, "data", ...parts)
const json = (file) => JSON.parse(readFileSync(file, "utf8"))

if (!existsSync(from("clean", "hexes.geojson"))) {
  throw new Error("The data folder is missing. On Vercel, allow files outside the root directory.")
}

const target = path.resolve(import.meta.dirname, "../public/data")
mkdirSync(target, { recursive: true })
for (const file of ["hexes.geojson", "top5.json", "sangkats.json", "sangkats.geojson"]) {
  cpSync(from("clean", file), path.join(target, file))
}
cpSync(from("odc", "final"), path.join(target, "odc"), { recursive: true })

const { city, water, big_roads, roads } = json(from("domroy-data", "demo", "site", "map.json"))
writeFileSync(path.join(target, "basemap.json"), JSON.stringify({ city, water, big_roads, roads }))

const { sangkats } = json(from("clean", "sangkats.json"))
for (const a of json(path.resolve(import.meta.dirname, "../src/data/areas.json"))) {
  const s = sangkats.find((x) => x.sangkat_id === a.sangkat_id)
  if (s?.label_lat !== a.lat || s?.label_lon !== a.lon) throw new Error(`src/data/areas.json does not match the frozen data: ${a.name}`)
}

const facts = json(path.resolve(import.meta.dirname, "../src/data/facts.json"))
const cells = json(from("domroy-data", "reports", "cells.json"))
const top5 = json(from("clean", "top5.json"))
const hexes = json(from("clean", "hexes.json"))
const places = readFileSync(from("clean", "facilities.csv"), "utf8")
/* A line break inside a name is in quotes, so only a line that starts with an id is a new place. */
const mapped = readFileSync(from("places", "final", "places.csv"), "utf8").match(/^p-[0-9a-f]{12},/gm)?.length
const count = (vertical) => places.match(new RegExp(`,${vertical},\\d+\\.\\d+,\\d+\\.\\d+,`, "g"))?.length

const real = {
  data_date: hexes.meta.data_updated,
  people: cells.people_in_squares,
  hexes: hexes.hexes.length,
  health_places: count("clinic"),
  education_places: count("school"),
  beyond_clinic: cells.health.beyond_1000m.count,
  beyond_clinic_pct: cells.health.beyond_1000m.pct,
  beyond_school: cells.education.beyond_1000m.count,
  beyond_school_pct: cells.education.beyond_1000m.pct,
  sangkats: json(from("clean", "sangkats.json")).sangkats.length,
  places: mapped,
  top5_clinic: top5.clinic.at(-1).newly_reached_running_total,
  top5_school: top5.school.at(-1).newly_reached_running_total,
}
const wrong = Object.keys({ ...real, ...facts }).filter((key) => real[key] !== facts[key])
if (wrong.length) {
  throw new Error(`src/data/facts.json does not match the frozen data: ${wrong.map((k) => `${k} is ${real[k]}, not ${facts[k]}`).join("; ")}`)
}
console.log("Open data copied, and the numbers on the pages match it.")
