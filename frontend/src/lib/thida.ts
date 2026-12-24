/**
 * Thida's fixed rules, for when her language model (src/lib/thida-ai.ts) is off, fails or is not meant for the
 * question. She reads a question with src/data/thida-words.ts and fills fixed sentences with numbers from the
 * open data, so she can't invent one: when the data has no answer, she says so. Her Khmer is in src/lib/km.ts.
 */
import facts from "@/data/facts.json"
import { has, hasAny, khans, nicknames, plain, typeWords, verticalWords, words } from "@/data/thida-words"
import {
  ApiError, getBusiness, getBusinessMap, getHexes, getListings, getPlaceTypes, getStatic, getTop5,
  type BusinessArea, type HexProps, type Listing, type PlaceType, type Sangkat as MapSangkat, type Vertical,
} from "./api"
import { trIn, type Language } from "./i18n"
import { count, listingPriceIn, listingTitleIn } from "./labels"
import { mapHref } from "./map-link"

export type Item = { title: string; detail: string; href: string }
export type Reply = { language: Language; lines: string[]; items?: Item[]; link?: { label: string; href: string }; source?: string }
/** The file on this website also has the totals for each Sangkat. */
type Sangkat = MapSangkat & { population: number; clinic_count: number; school_count: number }
type Topic = { kind: "gap"; vertical: Vertical } | { kind: "business"; id: string }
type Area = { name: string; name_km: string; sangkats: Sangkat[]; khan: boolean }
/** What the last question was about, so "and in Sen Sok?" works. */
export type Memory = { topic?: Topic; areas?: Area[] }

/** The big files are loaded once per visit. A failed load is tried again with the next question. */
function once<T>(load: () => Promise<T>) {
  let kept: Promise<T> | undefined
  return () => (kept ??= load().catch((error: unknown) => { kept = undefined; throw error }))
}
const loadHexes = once(async () => new Map((await getHexes()).features.map((f) => [f.properties.hex_id, f.properties])))
export const loadSangkats = once(async () => (await getStatic<{ sangkats: Sangkat[] }>("sangkats.json")).sangkats)
const loadTop5 = once(getTop5)
const loadTypes = once(async () => (await getPlaceTypes()).place_types)

/** Khmer questions get Khmer answers. A lone name such as "BKK1" follows the page. */
export const languageOf = (question: string, page: Language): Language =>
  /[\u1780-\u17ff]/.test(question) ? "km" : (question.match(/[a-z]{2,}/gi)?.length ?? 0) > 1 ? "en" : page

/** Finds the places named in a question, the longest name first, and returns the question without them. */
function findAreas(question: string, sangkats: Sangkat[]): { areas: Area[]; rest: string } {
  const wantsSangkat = hasAny(question, ["sangkat", "សង្កាត់"])
  const names: { word: string; area: Area; rank: number }[] = []
  const add = (list: string[], area: Area, rank: number) => { if (area.sangkats.length) for (const n of list) names.push({ word: plain(n), area, rank }) }
  for (const k of khans) add([k.name, k.khan, k.name_km, ...k.also], { name: k.name, name_km: k.name_km, sangkats: sangkats.filter((s) => s.khan === k.khan), khan: true }, wantsSangkat ? 2 : 0)
  for (const n of nicknames) add([n.name, n.name_km, ...n.also], { name: n.name, name_km: n.name_km, sangkats: sangkats.filter((s) => s.name.startsWith(n.starts)), khan: false }, 1)
  for (const s of sangkats) add([s.name, s.name_km], { name: s.name, name_km: s.name_km, sangkats: [s], khan: false }, 1)
  names.sort((a, b) => b.word.length - a.word.length || a.rank - b.rank)
  const found: Area[] = []
  const place = new Map<Area, number>()
  let rest = question
  for (const { word, area } of names) if (has(rest, word)) { found.push(area); place.set(area, question.indexOf(word)); rest = rest.replace(word, " ") }
  return { areas: found.sort((a, b) => place.get(a)! - place.get(b)!).slice(0, 2), rest }
}

/** The kind of place in a question, the longest match first: "dental clinic" is not a clinic. */
async function findTopic(question: string): Promise<Topic | undefined> {
  const best = (list: [Topic, string[]][]) => list
    .flatMap(([topic, names]) => names.map((n) => ({ topic, word: plain(n) })))
    .filter(({ word }) => word.length > 2 && has(question, word))
    .sort((a, b) => b.word.length - a.word.length)[0]?.topic
  const known = best([
    ...(["clinic", "school"] as const).map((v): [Topic, string[]] => [{ kind: "gap", vertical: v }, verticalWords[v]]),
    ...Object.entries(typeWords).map(([id, names]): [Topic, string[]] => [{ kind: "business", id }, names]),
  ])
  if (known || question.length < 4) return known
  const types = await loadTypes().catch((): PlaceType[] => [])
  return best(types.map((t) => [{ kind: "business", id: t.id }, [t.name, ...(t.name_km ? [t.name_km] : [])]]))
}

/** The number in "why number 2", also in Khmer digits. */
const rankIn = (question: string) => {
  const digit = question.match(/[1-5១-៥]/)?.[0] ?? "1"
  return Number("១២៣៤៥".includes(digit) ? "១២៣៤៥".indexOf(digit) + 1 : digit)
}
/** "a coffee shop", "an optician", but "jewelry and watches". */
const withArticle = (name: string) => (/ and |, |s$/.test(name) ? name : `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`)

const openers = ["Sure!", "Of course!", "Good question!"]

/** `hexId` is the area that is open on the map now, if any. `turn` only varies how she starts. */
export async function askThida(asked: string, page: Language, hexId: string | null, memory: Memory, turn: number): Promise<{ reply: Reply; memory: Memory }> {
  const language = languageOf(asked, page)
  const t = (text: string, ...values: (string | number)[]) => trIn(language, text, ...values)
  const q = plain(asked)
  const says = (list: string[]) => hasAny(q, list)
  const keep = (reply: Omit<Reply, "language">, next: Memory = memory) => ({ reply: { language, ...reply }, memory: next })
  const hello = t(openers[turn % openers.length])
  const openData = t("Source: {0}", `${t("Domroy open data")}, ${facts.data_date}`)
  const method = { label: t("How it works"), href: "/methodology" }

  try {
    if (says(words.success)) return keep({ lines: [t("I wish I could promise that, but I can't. Our scores compare areas with open data. They are not a chance of success, so please visit the place and talk to people there too."), t("I can show you where the gaps are, though. What would you like to open?")], link: method })
    if (says(words.unknown)) return keep({ lines: [t("Sorry, our open data doesn't cover that, and I don't want to guess."), t("I can tell you about people, clinics, schools, shops and competitors in any area. Want to try one?")] })
    if (says(words.who)) return keep({ lines: [t("I'm Thida, the guide of Domroy! I'm a computer assistant, not a real person."), t("I look up Phnom Penh's open data for you: the Top 5 places for a clinic or a school, room for a new shop, and who lives in each area. If I don't have a number, I'll tell you.")] })

    const { areas: named, rest } = findAreas(q, await loadSangkats())
    const hexes = await loadHexes()
    const here = hexId && !named.length ? hexes.get(hexId) : undefined
    const wantsThere = hasAny(rest, words.there)

    if (hasAny(rest, words.listing)) return keep(await listings(named), named.length ? { ...memory, areas: named } : memory)

    let topic = await findTopic(rest)
    const areas = named.length ? named : wantsThere ? memory.areas ?? [] : []
    const wantsHere = !named.length && hasAny(rest, words.here)
    if (wantsHere && !here) return keep({ lines: [t("Which area do you mean? Tap one on the map, or tell me its name, such as Sen Sok or BKK1.")], link: { label: t("Open the map"), href: "/explore" } }, topic ? { ...memory, topic } : memory)

    /* "Why is number 2 there?" is about the Top 5. */
    if (!named.length && hasAny(rest, words.why) && (topic?.kind === "gap" || memory.topic?.kind === "gap")) {
      const vertical = topic?.kind === "gap" ? topic.vertical : (memory.topic as { vertical: Vertical }).vertical
      return keep(await why(vertical, rankIn(rest)), { ...memory, topic: { kind: "gap", vertical } })
    }

    /* "What about Sen Sok?" keeps the subject of the last question. */
    const followsUp = named.length > 0 && !topic && hasAny(rest, ["what about", "how about", "and in", "and", "ចុះ"])
    if (followsUp || (areas.length && !topic && hasAny(rest, words.best))) topic ??= memory.topic
    const next: Memory = { topic: topic ?? memory.topic, areas: areas.length ? areas : memory.areas }

    if (wantsHere && here) return keep(topic ? await oneHex(here, topic) : overview(here), next)
    if (areas.length) return keep(await inAreas(areas, topic), next)

    if (topic) {
      if (topic.kind === "gap" && says(words.people)) return keep(city(topic.vertical), next)
      if (says(words.method) && !says(words.best)) return keep(howItWorks(), next)
      return keep(topic.kind === "gap" ? await top5(topic.vertical) : await topAreas(topic.id), next)
    }
    if (says(words.people)) return keep(city())
    if (says(words.method)) return keep(howItWorks())
    if (says(words.best)) return keep({ lines: [t("I'd love to help you choose! What would you like to open: a clinic, a school, a coffee shop, or something else?")] })
    if (says(words.thanks)) return keep({ lines: [t("You're welcome! Ask me anytime.")] })
    if (says(words.bye)) return keep({ lines: [t("Bye for now! Good luck with your plan.")] })
    if (says(words.hello)) return keep({ lines: [t("Hello! I'm happy to see you. Which area or business are you thinking about?")] })
    return keep({ lines: [t("Hmm, I didn't quite get that. Sorry!"), t("Try a kind of place and an area, for example \"coffee shop in Sen Sok\" or \"top 5 places for a clinic\".")] })
  } catch (error) {
    if (!(error instanceof ApiError)) { console.error(error); return keep({ lines: [t("Something went wrong. Please try again.")] }) }
    return keep({ lines: [t("Sorry, I can't reach the Domroy server right now, so I can't check the numbers. Please ask me again in a minute.")] })
  }

  /* ---------- Answers ---------- */

  function nameIn(s: Pick<Sangkat, "name" | "name_km"> | undefined) { return s ? (language === "km" ? s.name_km : s.name) : t("Phnom Penh") }
  function areaName(a: Area) { return a.khan ? t("Khan {0}", nameIn(a)) : nameIn(a) }
  async function sangkatOf(hex: HexProps | undefined) { return nameIn((await loadSangkats()).find((s) => s.sangkat_id === hex?.sangkat_id)) }

  async function top5(vertical: Vertical): Promise<Omit<Reply, "language">> {
    const hexes = await loadHexes()
    const sites = (await loadTop5())[vertical]
    const total = count(sites[sites.length - 1].newly_reached_running_total)
    return {
      lines: [`${hello} ${vertical === "clinic"
        ? t("These are the Top 5 places for a new clinic. Together they would bring about {0} more people within 1 km of a clinic or hospital.", total)
        : t("These are the Top 5 places for a new school. Together they would bring about {0} more children within 1 km of a school.", total)}`],
      items: await Promise.all(sites.map(async (s) => ({
        title: `${s.rank}. ${await sangkatOf(hexes.get(s.hex_id))}`,
        detail: vertical === "clinic" ? t("+{0} people", count(s.newly_reached)) : t("+{0} children", count(s.newly_reached)),
        href: mapHref(vertical, s.hex_id),
      }))),
      source: openData,
    }
  }

  async function why(vertical: Vertical, rank: number): Promise<Omit<Reply, "language">> {
    const data = await loadTop5()
    const site = data[vertical].find((s) => s.rank === rank) ?? data[vertical][0]
    const place = await sangkatOf((await loadHexes()).get(site.hex_id))
    const reasons = language === "km" ? site.explanation_km : site.explanation_en
    return {
      lines: [`${hello} ${t(vertical === "clinic" ? "{0} is number {1} for a new clinic. Here is why:" : "{0} is number {1} for a new school. Here is why:", place, site.rank)}`, ...reasons],
      link: { label: t("Show on the map"), href: mapHref(vertical, site.hex_id) },
      source: language === "km" && !data.meta.khmer_approved_by ? `${openData} · ${t("Draft translation")}` : openData,
    }
  }

  async function typeOf(id: string) {
    const type = (await loadTypes()).find((x) => x.id === id)
    if (!type) throw new ApiError(404, "no_type", "This type is not in the data.")
    return { type, name: language === "km" ? type.name_km ?? type.name : withArticle(type.name.toLowerCase()) }
  }
  function noScore(type: PlaceType, name: string): Omit<Reply, "language"> {
    return {
      lines: [t("I can't rank areas for {0} yet.", name), t(type.note ?? "This type has no score, so the map has no colors."), t("You can still see the ones we know on the map.")],
      link: { label: t("Show on the map"), href: mapHref(type.id) },
    }
  }
  function roomText(a: BusinessArea) {
    return t("{0}/100, competitors within 1 km: {1}", a.room_score ?? 0, count(a.competitors))
  }

  async function topAreas(id: string): Promise<Omit<Reply, "language">> {
    const { type, name } = await typeOf(id)
    if (!type.has_score) return noScore(type, name)
    const hexes = await loadHexes()
    const seen = new Set<string>()
    const best = (await getBusinessMap(id)).filter((a) => {
      const sangkat = hexes.get(a.hex_id)?.sangkat_id
      if (!sangkat || seen.has(sangkat)) return false
      seen.add(sangkat)
      return true
    }).slice(0, 5)
    return {
      lines: [`${hello} ${t("For {0}, these areas have the most room to compete, which means many residents for each shop.", name)}`, t("It only compares areas. It doesn't know rent or how many people pass by.")],
      items: await Promise.all(best.map(async (a) => ({ title: await sangkatOf(hexes.get(a.hex_id)), detail: roomText(a), href: mapHref(id, a.hex_id) }))),
      source: openData,
    }
  }

  async function inAreas(areas: Area[], topic?: Topic): Promise<Omit<Reply, "language">> {
    const lines: string[] = [], items: Item[] = []
    const all = [...(await loadHexes()).values()]
    const inside = (a: Area) => { const ids = new Set(a.sangkats.map((s) => s.sangkat_id)); return all.filter((h) => ids.has(h.sangkat_id)) }

    if (topic?.kind === "business") {
      const { type, name } = await typeOf(topic.id)
      if (!type.has_score) return noScore(type, name)
      const scores = new Map((await getBusinessMap(topic.id)).map((b) => [b.hex_id, b]))
      for (const a of areas) {
        const best = inside(a).flatMap((h) => scores.get(h.hex_id) ?? []).sort((x, y) => (y.room_score ?? 0) - (x.room_score ?? 0))[0]
        if (!best) { lines.push(t("{0} has too few residents for a score.", areaName(a))); continue }
        lines.push(t("In {0}, the spot with the most room for {1} scores {2} out of 100. Within 1 km it has {3} people and {4} competitors that we know of.", areaName(a), name, best.room_score ?? 0, count(best.people_within), count(best.competitors)))
        items.push({ title: areaName(a), detail: t("Show on the map"), href: mapHref(topic.id, best.hex_id) })
      }
      lines.push(t("The real number of competitors can be higher, so please check on the street too."))
    } else if (topic) {
      const { vertical } = topic, clinic = vertical === "clinic"
      for (const a of areas) {
        const best = inside(a).sort((x, y) => y[`newly_reached_${vertical}`] - x[`newly_reached_${vertical}`])[0]
        const reach = best?.[`newly_reached_${vertical}`] ?? 0
        if (!best || !reach) { lines.push(t(clinic ? "Good news for {0}: people there already live within 1 km of a clinic or hospital, so a new one would reach nobody new." : "Good news for {0}: children there already live within 1 km of a school, so a new one would reach nobody new.", areaName(a))); continue }
        lines.push(t(clinic ? "In {0}, a new clinic at the best spot would bring about {1} more people within 1 km of a clinic or hospital. Its gap score is {2} out of 100." : "In {0}, a new school at the best spot would bring about {1} more children within 1 km of a school. Its gap score is {2} out of 100.", areaName(a), count(reach), best[`gap_score_${vertical}`]))
        items.push({ title: areaName(a), detail: t("Show on the map"), href: mapHref(vertical, best.hex_id) })
      }
    } else {
      for (const a of areas) {
        const sum = (key: "population" | "clinic_count" | "school_count") => count(a.sangkats.reduce((n, s) => n + s[key], 0))
        lines.push(t("In our data, {0} has about {1} residents. Health places: {2}. Schools: {3}.", areaName(a), sum("population"), sum("clinic_count"), sum("school_count")))
        const busiest = inside(a).sort((x, y) => y.population - x.population)[0]
        if (busiest) items.push({ title: areaName(a), detail: t("Show on the map"), href: mapHref("clinic", busiest.hex_id) })
      }
      if (areas.some((a) => a.khan)) lines.push(t("Our open data uses the older map with 12 Khans."))
      lines.push(t("What would you like to open there? I can check a clinic, a school or a shop."))
    }
    return { lines: [`${hello} ${lines[0]}`, ...lines.slice(1)], items, source: openData }
  }

  /** The hexagon that is open on the map. */
  function overview(hex: HexProps): Omit<Reply, "language"> {
    return {
      lines: [`${hello} ${t("About {0} people live in the area you opened. Within 1 km, health places: {1}, schools: {2}.", count(hex.population), hex.clinic_count_1km, hex.school_count_1km)}`, t("The gap score is {0} out of 100 for a clinic and {1} for a school. Higher means more people would be helped.", hex.gap_score_clinic, hex.gap_score_school)],
      source: openData,
    }
  }
  async function oneHex(hex: HexProps, topic: Topic): Promise<Omit<Reply, "language">> {
    if (topic.kind === "gap") {
      const v = topic.vertical
      return { lines: [`${hello} ${t(v === "clinic" ? "A new clinic here would bring about {0} more people within 1 km of a clinic or hospital. The gap score is {1} out of 100." : "A new school here would bring about {0} more children within 1 km of a school. The gap score is {1} out of 100.", count(hex[`newly_reached_${v}`]), hex[`gap_score_${v}`])}`], source: openData }
    }
    const { type, name } = await typeOf(topic.id)
    const detail = await getBusiness(hex.hex_id, topic.id, 1000)
    const lines = [`${hello} ${t("Within 1 km of here we know {0} places of this kind ({1}), for {2} people.", count(detail.competitors), language === "km" ? name : type.name.toLowerCase(), count(detail.people_within))}`]
    if (type.has_score && detail.room_score !== null) lines.push(t("Room to compete is {0} out of 100. Higher means more residents for each shop.", detail.room_score))
    else if (!type.has_score) lines.push(t(type.note ?? "This type has no score, so the map has no colors."))
    const closest = detail.nearest.find((p) => p.name)
    if (closest) lines.push(t("The closest one with a name is {0}, {1} m away in a straight line.", closest.name ?? "", count(Math.round(closest.distance_m))))
    return { lines, link: { label: t("Show on the map"), href: mapHref(topic.id, hex.hex_id) }, source: openData }
  }

  function city(vertical?: Vertical): Omit<Reply, "language"> {
    const lines = [`${hello} ${t("Our data counts about {0} people in Phnom Penh.", count(facts.people))}`]
    if (vertical !== "school") lines.push(t("About {0} of them ({1}%) live more than 1 km from a clinic or hospital.", count(facts.beyond_clinic), facts.beyond_clinic_pct))
    if (vertical !== "clinic") lines.push(t("About {0} children aged 5 to 17 ({1}%) live more than 1 km from a school.", count(facts.beyond_school), facts.beyond_school_pct))
    return { lines, link: { label: t("Open the map"), href: mapHref(vertical ?? "clinic") }, source: openData }
  }
  function howItWorks(): Omit<Reply, "language"> {
    return {
      lines: [
        `${hello} ${t("All my numbers come from open data: OpenStreetMap, Overture Maps, WorldPop and Open Development Cambodia.")}`,
        t("The gap score counts people who are not within 1 km of a clinic or a school today, and would be if a new one opened there."),
        t("Some places are missing from the open data, and 1 km is a straight line. So please use it as a first check, then visit."),
      ],
      link: method,
    }
  }

  async function listings(areas: Area[]): Promise<Omit<Reply, "language">> {
    const market = { label: t("Open the marketplace"), href: "/marketplace" }
    let all: Listing[]
    try { all = await getListings() } catch { return { lines: [t("Sorry, I can't open the listings right now. Please try the marketplace again in a minute.")], link: market } }
    const rent = says(words.rent), sale = says(words.sale)
    const ids = areas.length ? new Set(areas.flatMap((a) => a.sangkats.map((s) => s.sangkat_id))) : null
    const fits = all.filter((l) => (!ids || ids.has(l.sangkat_id)) && (rent === sale || l.transaction_type === (rent ? "rent" : "sale")))
    if (!fits.length) return { lines: [t("I looked, but there is no matching listing right now. Please check the marketplace again later.")], link: market }
    const sangkats = new Map((await loadSangkats()).map((s) => [s.sangkat_id, s]))
    return {
      lines: [`${hello} ${t("I found {0} matching listings. Here are the first ones:", count(fits.length))}`, ...(fits.some((l) => l.is_demo) ? [t("The ones marked \"Demo data\" are invented examples, not real places.")] : [])],
      items: fits.slice(0, 3).map((l) => ({
        title: `${listingTitleIn(language, l)}, ${nameIn(sangkats.get(l.sangkat_id))}`,
        detail: `${listingPriceIn(language, l)}${l.is_demo ? ` · ${t("Demo data")}` : ""}`,
        href: `/marketplace/${l.id}`,
      })),
      link: market,
    }
  }
}
