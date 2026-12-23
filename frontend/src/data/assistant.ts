import { tr } from "@/lib/i18n"
import type { Message } from "@/lib/store"
import { pickListings, understand } from "./chat-rules"
import { analyze, areaById, areas, localName, money, placeOf, priceOf, type CategoryId, type Listing, type Place } from "./engine"
import { placeLatLng, toLatLng } from "./latlng"

/** Offline assistant. It only repeats numbers from the sample data and says so when it has none. */
export const suggestions = ["Is this area a good fit?", "Who are the closest competitors?", "What is the busiest time?", "Which area scores highest?", "What can I rent here?", "What are the risks?"]

const UNKNOWN = () => tr("I don't have data for that. I can answer questions about scores, competitors, busy times, customers, properties and risks for an area.")

export function answer(question: string, current: Place | null, currentCategory: CategoryId, listings: Listing[]): Message {
  const { intent, areaIds, category: named, wish } = understand(question, areas)
  const mentioned = areaIds.map((id) => areaById(id)!)
  const place = mentioned[0] ? placeOf(mentioned[0]) : current
  const category = (named as CategoryId | undefined) ?? currentCategory
  const say = (text: string, sources: string[], link?: Message["link"], more: Pick<Message, "listingIds" | "focus"> = {}): Message => ({ from: "domroy", text, sources, link, ...more })
  const focusOn = (p: Place): Message["focus"] => ({ ...placeLatLng(p), label: localName(p) })

  const from = { profile: tr("Area profile"), places: tr("Map places"), counts: tr("Street counts"), listings: tr("Property listings") }
  const analysisLink = { label: tr("See the analysis"), route: "/analysis" }

  if (intent === "greeting") return say(tr("Hello! Ask me about an area, its competitors, or places to rent or buy."), [])
  if (intent === "top") {
    const top = areas.map((a) => analyze(placeOf(a), category, undefined, listings)).sort((a, b) => b.score - a.score).slice(0, 3)
    const ranking = top.map((x) => `${localName(x.place)} (${x.score})`).join(", ")
    return say(tr("For a {0}, the highest scores within 1 km are {1}. {2} leads with demand at {3} and access at {4}.", top[0].category.one, ranking, localName(top[0].place), top[0].demand, top[0].access), [from.profile, from.places], { label: tr("Compare areas"), route: "/compare" }, { focus: focusOn(top[0].place) })
  }
  if (intent === "compare" && (mentioned.length > 1 || current)) {
    const pair = (mentioned.length > 1 ? mentioned.slice(0, 2).map((a) => placeOf(a)) : [current!, place!]).map((p) => analyze(p, category, undefined, listings))
    const [a, b] = [...pair].sort((x, y) => y.score - x.score)
    const nameA = localName(a.place), nameB = localName(b.place)
    return say(a.score === b.score
      ? tr("{0} and {1} both score {2} for a {3}. Competitors: {4} in {0} and {5} in {1}.", nameA, nameB, a.score, a.category.one, a.competitors.length, b.competitors.length)
      : tr("{0} scores {1} and {2} scores {3} for a {4}. Demand is {5} against {6}, and competitors number {7} against {8}.", nameA, a.score, nameB, b.score, a.category.one, a.demand, b.demand, a.competitors.length, b.competitors.length), [from.profile, from.places], { label: tr("Compare areas"), route: "/compare" })
  }
  if (intent === "property") {
    const pool = listings.filter((l) => l.status !== "Draft").map((l) => ({ ...l, ...toLatLng(l) }))
    const around = place ? { ...placeLatLng(place), radius: place.radius } : null
    const { picks, total, elsewhere } = pickListings(pool, wish, around, mentioned.length > 0)
    const list = picks.map((l) => `${tr(l.title)}, ${money(l.price)} ${priceOf(l).per}`).join("; ")
    const text = !picks.length ? tr("No property matches that. Try a higher price, another area or fewer details.")
      : elsewhere ? tr("Nothing in {0} matches. Matches in other areas: {1}. {2}.", localName(place!), total, list)
      : place ? tr("Properties listed inside this area: {0}. {1}.", total, list)
      : tr("Properties that match: {0}. {1}.", total, list)
    const first = picks[0]
    return say(text, [from.listings], { label: tr("Open the marketplace"), route: "/marketplace" }, {
      listingIds: picks.map((l) => l.id),
      focus: elsewhere || !place ? first && { lat: first.lat, lng: first.lng, label: tr(first.title) } : focusOn(place),
    })
  }
  if (intent === "unknown") return say(UNKNOWN(), [])
  if (!place) return say(tr("Choose a location first, or name an area such as BKK1 or Toul Kork, and ask again."), [], { label: tr("Open the map"), route: "/explore" })

  const a = analyze(place, category, undefined, listings)
  const name = localName(place)
  if (intent === "competitors") {
    const closest = a.competitors.slice(0, 3).map((c) => tr("{0} ({1} m, rated {2})", c.name, c.meters, c.rating)).join(", ")
    return say(a.competitors.length
      ? tr("Competitors for a {0} in {1}: {2}, and {3} are direct. The closest are {4}.", a.category.one, name, a.competitors.length, a.direct, closest)
      : tr("I found no competing {0} inside this area.", a.category.many), [from.places], { label: tr("See competitors"), route: "/competitors" }, { focus: focusOn(place) })
  }
  if (intent === "time") {
    const quiet = a.footfall.reduce((m, f) => (f.people < m.people ? f : m))
    return say(tr("Streets in {0} are busiest at {1}, with about {2} people passing an hour. The quietest hour counted is {3}.", name, a.peak.hour, a.peak.people, quiet.hour), [from.counts], analysisLink, { focus: focusOn(place) })
  }
  if (intent === "risks") return say(a.weaknesses.join(" "), [from.profile, from.places], analysisLink, { focus: focusOn(place) })
  if (intent === "customers") {
    const groups = a.people.map((p) => `${tr(p.group)} ${p.value}`).join(", ")
    return say(tr("Scores out of 100 in {0}: {1}. These are scores, not head counts.", name, groups), [from.profile], analysisLink, { focus: focusOn(place) })
  }
  return say(tr("{0} scores {1} out of 100 for a {2}: {3}. Demand is {4}, access is {5} and room to compete is {6}. {7}", name, a.score, a.category.one, a.verdict.toLowerCase(), a.demand, a.access, a.room, a.weaknesses[0]), [from.profile, from.places], analysisLink, { focus: focusOn(place) })
}
