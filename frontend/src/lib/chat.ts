import facts from "@/data/facts.json"
import { ApiError, getBusiness, getBusinessMap, getHexes, getListings, getPlaceTypes, getSangkats, getTop5, type HexProps, type PlaceType, type Sangkat, type Vertical } from "./api"
import type { ChatMessage } from "./chat-widget"
import { getLanguage, tr } from "./i18n"
import { count, listingPrice, listingTitle, meters, nameOf, sangkatName } from "./labels"

/**
 * The assistant. No AI model is involved: rules find the topic and the area, and every number comes
 * from the same API as the map. When our open data has no answer, it says so.
 */
export const suggestions = ["Where is a new clinic most needed?", "Where is a new school most needed?", "How is this area for a coffee shop?", "What can I rent here?", "What are the limits of the data?"]

const openData = "OpenStreetMap, Overture Maps Foundation, WorldPop, Open Development Cambodia"

/** English words must stand alone, with an optional s. Khmer has no spaces, so any match counts. */
const says = (q: string, words: string[]) =>
  words.some((w) => (/^[a-z0-9 ]+$/.test(w) ? new RegExp(`\\b${w}s?\\b`).test(q) : q.includes(w)))

/** The files behind the map never change during a visit, so they load once. */
const cache = new Map<string, Promise<unknown>>()
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  const known = cache.get(key) as Promise<T> | undefined
  if (known) return known
  const loading = load()
  cache.set(key, loading)
  loading.catch(() => cache.delete(key))
  return loading
}

/** Short names people use, next to the official spelling in the data. */
const nicknames: Record<string, string[]> = {
  "boeng keng kang ti muoy": ["bkk1", "bkk 1", "boeung keng kang 1"],
  "boeng keng kang ti pir": ["bkk2", "bkk 2", "boeung keng kang 2"],
  "boeng keng kang ti bei": ["bkk3", "bkk 3", "boeung keng kang 3"],
}
const typeWords: Record<string, string[]> = {
  coffee_shop: ["coffee", "cafe", "café", "កាហ្វេ"], convenience_store: ["minimart", "mini mart"], hair_and_beauty_salon: ["salon", "barber", "hairdresser"],
  gym: ["fitness"], hotel: ["guesthouse"], drinks_shop: ["liquor store"], dental_clinic: ["dentist"],
}

/** Longest names first, so "Chrouy Changvar" never hides a longer name that contains it. */
export function findSangkats(q: string, sangkats: Sangkat[]) {
  let rest = q
  const found: Sangkat[] = []
  for (const s of [...sangkats].sort((a, b) => b.name.length - a.name.length)) {
    const name = s.name.toLowerCase()
    const hit = [name, s.name_km, ...(nicknames[name] ?? [])].find((n) => says(rest, [n]))
    if (hit) { found.push(s); rest = rest.replace(hit, " ") }
  }
  return found.sort((a, b) => q.indexOf(a.name.toLowerCase()) - q.indexOf(b.name.toLowerCase()))
}
export const findType = (q: string, types: PlaceType[]) =>
  types.find((t) => says(q, [t.id.replaceAll("_", " "), ...(t.name_km ? [t.name_km] : []), ...(typeWords[t.id] ?? [])]))

const maxPrice = (q: string) => {
  const m = q.match(/(?:under|below|less than|up to|at most|max|maximum|budget(?: of| is)?|ក្រោម)\s*\$?\s*(\d[\d,]*)\s*(k)?\b/) ?? q.match(/\$\s*(\d[\d,]*)\s*(k)?\b/)
  return m ? String(Number(m[1].replaceAll(",", "")) * (m[2] ? 1000 : 1)) : undefined
}

const reply = (text: string, more: Partial<ChatMessage> = {}): ChatMessage => ({ from: "domroy", text, ...more })

async function topSites(vertical: Vertical): Promise<ChatMessage> {
  const sites = (await once("top5", getTop5))[vertical]
  const total = count(sites[sites.length - 1].newly_reached_running_total)
  const list = sites.map((s) => `${s.rank}. ${s.sangkat} (+${count(s.newly_reached)})`).join(", ")
  const open = sites.filter((s) => s.status === "unconfirmed").map((s) => s.rank).join(", ")
  const caution = open && ` ${tr("Still to be checked on the ground: number {0}.", open)}`
  return reply((vertical === "clinic"
    ? tr("The Top 5 places for a new clinic are {0}. Together they would bring {1} more people within 1 km.", list, total)
    : tr("The Top 5 places for a new school are {0}. Together they would bring {1} more children within 1 km.", list, total)) + caution,
  { sources: openData, focus: { hexId: sites[0].hex_id, layer: vertical } })
}

async function topForBusiness(type: PlaceType, name: string, hexes: HexProps[], sangkats: Sangkat[]): Promise<ChatMessage> {
  const areas = (await getBusinessMap(type.id)).filter((a) => a.room_score !== null).sort((a, b) => b.room_score! - a.room_score!)
  if (!areas.length) return reply(tr("Our open data has no answer to that."))
  const language = getLanguage()
  const names = [...new Set(areas.slice(0, 40).map((a) => sangkatName(sangkats.find((s) => s.sangkat_id === hexes.find((h) => h.hex_id === a.hex_id)?.sangkat_id), language)))].slice(0, 3).join(", ")
  return reply(tr("{0}: areas with the most residents per shop are in {1}. This compares areas and is not a chance of success.", name, names), { sources: openData, focus: { hexId: areas[0].hex_id, layer: type.id } })
}

async function properties(q: string, area: Sangkat | undefined, place: string): Promise<ChatMessage> {
  const deal = says(q, ["buy", "sale", "purchase", "ទិញ", "លក់"]) ? "sale" : says(q, ["rent", "rental", "lease", "ជួល"]) ? "rent" : undefined
  const found = await getListings({ sangkat_id: area?.sangkat_id, transaction_type: deal, max_price: maxPrice(q) })
  if (!found.length) return reply(area ? tr("No matching active listings in {0}.", place) : tr("No matching active listings in Domroy."))
  const picks = [...found].sort((a, b) => a.price_usd - b.price_usd).slice(0, 3)
  return reply(tr("Matching listings in {0}: {1}. The cheapest come first. Listings never change a score.", place, count(found.length)), {
    listings: picks.map((l) => ({ id: l.id, title: listingTitle(l), price: listingPrice(l), demo: l.is_demo })),
  })
}

function serviceGap(hex: HexProps, place: string, verticals: Vertical[]) {
  return verticals.map((v) => v === "clinic"
    ? tr("{0}: healthcare gap score {1}/100. The nearest health place is {2} away, and a new clinic would newly reach {3} people.", place, hex.gap_score_clinic, meters(hex.nearest_clinic_km * 1000), count(hex.newly_reached_clinic))
    : tr("{0}: education gap score {1}/100. The nearest school is {2} away, and a new school would newly reach {3} children.", place, hex.gap_score_school, meters(hex.nearest_school_km * 1000), count(hex.newly_reached_school))).join(" ")
}

async function answer(question: string, currentHex: string | null): Promise<ChatMessage> {
  const q = question.toLowerCase()
  const language = getLanguage()
  const wantsSchool = says(q, ["school", "education", "kindergarten", "សាលា", "អប់រំ"])
  const wantsClinic = says(q, ["clinic", "hospital", "health", "healthcare", "doctor", "គ្លីនិក", "មន្ទីរពេទ្យ", "សុខភាព"])

  if (says(q, ["foot traffic", "footfall", "traffic", "busy", "busiest", "rating", "review", "revenue", "profit", "income", "មមាញឹក", "ចំណូល", "ចំណេញ"]))
    return reply(tr("No open source we use has visitor counts, ratings or income, so I can't answer that."))
  if (says(q, ["limit", "accurate", "accuracy", "method", "source", "reliable", "ដែនកំណត់", "ប្រភព"]))
    return reply(tr("Some places are missing from open data, the population is an estimate for 2025, and 1 km is a straight line, not walking distance. \"Data and method\" in the menu has the full list."), { sources: openData })

  const [sangkats, map] = await Promise.all([once("sangkats", getSangkats), once("hexes", getHexes)])
  const hexes = map.features.map((f) => f.properties)
  const named = findSangkats(q, sangkats)
  const current = hexes.find((h) => h.hex_id === currentHex)
  const currentArea = sangkats.find((s) => s.sangkat_id === current?.sangkat_id)

  if (says(q, ["rent", "rental", "lease", "buy", "sale", "purchase", "property", "properties", "listing", "ជួល", "ទិញ", "លក់", "អចលនទ្រព្យ"])) {
    const area = named[0] ?? currentArea
    return properties(q, area, sangkatName(area, language))
  }

  /* The place types come only from the API. Clinics and schools still work when it is away. */
  const types = await once("types", getPlaceTypes).then((t) => t.place_types, () => [])
  const type = findType(q, types)
  const where = says(q, ["where", "which area", "best", "top", "most needed", "highest", "កន្លែងណា", "តំបន់ណា", "ល្អជាងគេ"])
  if (where && !named.length) {
    if (type && !(wantsClinic && type.id !== "dental_clinic")) return type.has_score ? topForBusiness(type, nameOf(type, language), hexes, sangkats) : reply(tr(type.note ?? "This type has no score, so the map has no colors."))
    return topSites(wantsSchool ? "school" : "clinic")
  }

  /* A named Sangkat stands for its hexagon with the most people, the same as the search on the map. */
  const areas = named.slice(0, 2).flatMap((s) => {
    const inside = hexes.filter((h) => h.sangkat_id === s.sangkat_id)
    return inside.length ? [{ hex: inside.reduce((a, b) => (b.population > a.population ? b : a)), place: sangkatName(s, language) }] : []
  })
  if (!areas.length && !named.length && current) areas.push({ hex: current, place: sangkatName(currentArea, language) })
  if (!areas.length) {
    if (says(q, ["hello", "hi", "hey", "help", "សួស្តី", "ជំរាបសួរ", "ជួយ"])) return reply(tr("Hello! Ask me where a clinic or school is needed, how an area is for a shop, or what is for rent."))
    if (says(q, ["how many people", "population", "ប្រជាជន"])) return reply(tr("{0} people live in the area we cover, and {1} of them live more than 1 km from a clinic or hospital.", count(facts.people), count(facts.beyond_clinic)), { sources: openData })
    if (type || named.length || wantsClinic || wantsSchool || says(q, ["area", "here", "this", "តំបន់", "ទីនេះ"])) return reply(tr("Choose an area on the map, or name a Sangkat such as Preaek Ta Sek, and ask again."))
    return reply(tr("Our open data has no answer to that."))
  }

  if (type) {
    const name = nameOf(type, language)
    const details = await Promise.all(areas.map(({ hex }) => getBusiness(hex.hex_id, type.id, 1000)))
    const lines = areas.map(({ place }, i) => {
      const d = details[i]
      const found = tr("{0}, {1}: {2} in the open data within 1 km, and {3} people live there.", place, name, count(d.competitors), count(d.people_within))
      return d.room_score === null || !type.has_score ? found : `${found} ${tr("Room to compete is {0}/100. This compares areas and is not a chance of success.", d.room_score)}`
    })
    return reply(lines.join(" "), { sources: openData, focus: { hexId: areas[0].hex.hex_id, layer: type.id } })
  }
  const verticals: Vertical[] = wantsSchool && !wantsClinic ? ["school"] : wantsClinic && !wantsSchool ? ["clinic"] : ["clinic", "school"]
  return reply(areas.map((a) => serviceGap(a.hex, a.place, verticals)).join(" "), { sources: openData, focus: { hexId: areas[0].hex.hex_id, layer: verticals[0] } })
}

export async function askDomroy(question: string, currentHex: string | null): Promise<ChatMessage> {
  try { return await answer(question, currentHex) } catch (error) {
    return reply(tr(error instanceof ApiError ? error.message : "The server can't be reached right now."))
  }
}
