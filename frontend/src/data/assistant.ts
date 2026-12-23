import type { Message } from "@/lib/store"
import { analyze, areas, categories, money, placeOf, type CategoryId, type Listing, type Place } from "./engine"

/** Mock assistant. It only repeats numbers from the sample data and says so when it has none. */
export const suggestions = ["Is this area a good fit?", "Who are the closest competitors?", "What is the busiest time?", "Which area scores highest?", "What can I rent here?", "What are the risks?"]

export function answer(question: string, current: Place | null, currentCategory: CategoryId, listings: Listing[]): Message {
  const q = question.toLowerCase()
  const mentioned = areas.filter((a) => q.includes(a.name.toLowerCase()) || q.includes(a.khmer))
  const place = mentioned[0] ? placeOf(mentioned[0]) : current
  const words = (c: (typeof categories)[number]) => [c.one, c.many, c.id, ...(c.id === "coffee" ? ["cafe"] : []), ...(c.id === "salon" ? ["barber"] : [])]
  const category = categories.find((c) => words(c).some((w) => q.includes(w)))?.id ?? currentCategory
  const say = (text: string, sources: string[], link?: Message["link"]): Message => ({ from: "domroy", text, sources, link })
  const has = (...w: string[]) => w.some((x) => q.includes(x))

  if (has("highest", "best area", "which area", "where should", "top area", "rank")) {
    const top = areas.map((a) => analyze(placeOf(a), category, undefined, listings)).sort((a, b) => b.score - a.score).slice(0, 3)
    return say(`For a ${top[0].category.one}, the highest scores within 1 km are ${top.map((t) => `${t.place.name} (${t.score})`).join(", ")}. ${top[0].place.name} leads with demand at ${top[0].demand} and access at ${top[0].access}.`, ["Area profile", "Map places"], { label: "Compare areas", route: "/compare" })
  }
  if (mentioned.length > 1 || (has("compare", " vs ", "versus", "better") && mentioned.length && current)) {
    const pair = (mentioned.length > 1 ? mentioned.slice(0, 2).map((a) => placeOf(a)) : [current!, place!]).map((p) => analyze(p, category, undefined, listings))
    const [a, b] = [...pair].sort((x, y) => y.score - x.score)
    return say(a.score === b.score
      ? `${a.place.name} and ${b.place.name} both score ${a.score} for a ${a.category.one}. ${a.place.name} has ${a.competitors.length} competitors and ${b.place.name} has ${b.competitors.length}.`
      : `${a.place.name} scores ${a.score} and ${b.place.name} scores ${b.score} for a ${a.category.one}. Demand is ${a.demand} against ${b.demand}, and competitors number ${a.competitors.length} against ${b.competitors.length}.`, ["Area profile", "Map places"], { label: "Compare areas", route: "/compare" })
  }
  if (!place) return say("Choose a location first, or name an area such as BKK1 or Toul Kork, and ask again.", [], { label: "Open the map", route: "/explore" })

  const a = analyze(place, category, undefined, listings)
  if (has("competitor", "competition", "rival", "closest", "how many"))
    return say(a.competitors.length
      ? `${place.name} has ${a.competitors.length} competitors for a ${a.category.one}, and ${a.direct} are direct. The closest are ${a.competitors.slice(0, 3).map((c) => `${c.name} (${c.meters} m, rated ${c.rating})`).join(", ")}.`
      : `I found no competing ${a.category.many} inside this area.`, ["Map places"], { label: "See competitors", route: "/competitors" })
  if (has("busy", "busiest", "time", "hour", "footfall", "people pass", "traffic"))
    return say(`Streets in ${place.name} are busiest at ${a.peak.hour}, with about ${a.peak.people} people passing an hour. The quietest hour counted is ${a.footfall.reduce((m, f) => (f.people < m.people ? f : m)).hour}.`, ["Street counts"], { label: "See the analysis", route: "/analysis" })
  if (has("rent", "property", "properties", "buy", "sale", "listing", "price", "budget")) {
    const list = [...a.properties].sort((x, y) => x.price - y.price)
    return say(list.length ? `${list.length} ${list.length === 1 ? "property is" : "properties are"} listed inside this area: ${list.slice(0, 3).map((l) => `${l.title}, ${money(l.price)}${l.deal === "rent" ? " a month" : " for sale"}`).join("; ")}.` : "No property is listed inside this area right now. Try a wider radius.", ["Property listings"], { label: "Open the marketplace", route: "/marketplace" })
  }
  if (has("risk", "weak", "problem", "bad", "concern", "avoid")) return say(a.weaknesses.join(" "), ["Area profile", "Map places"], { label: "See the analysis", route: "/analysis" })
  if (has("who live", "customer", "resident", "student", "office worker", "population"))
    return say(`In ${place.name}, ${a.people.map((p) => `${p.group.toLowerCase()} score ${p.value}`).join(", ")} out of 100. These are scores, not head counts.`, ["Area profile"], { label: "See the analysis", route: "/analysis" })
  if (has("score", "good", "fit", "suit", "open", "should i", "why", "strength", "demand", "access"))
    return say(`${place.name} scores ${a.score} out of 100 for a ${a.category.one}: ${a.verdict.toLowerCase()}. Demand is ${a.demand}, access is ${a.access} and room to compete is ${a.room}. ${a.weaknesses[0]}`, ["Area profile", "Map places"], { label: "See the analysis", route: "/analysis" })
  return say("I don't have data for that. I can answer questions about scores, competitors, busy times, customers, properties and risks for an area.", [])
}
