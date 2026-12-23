import { tr } from "@/lib/i18n"
import { km } from "@/lib/km"
import type { Message } from "@/lib/store"
import { analyze, areas, categories, localName, money, placeOf, priceOf, type CategoryId, type Listing, type Place } from "./engine"

/** Mock assistant. It only repeats numbers from the sample data and says so when it has none. */
export const suggestions = ["Is this area a good fit?", "Who are the closest competitors?", "What is the busiest time?", "Which area scores highest?", "What can I rent here?", "What are the risks?"]

export function answer(question: string, current: Place | null, currentCategory: CategoryId, listings: Listing[]): Message {
  const q = question.toLowerCase()
  const mentioned = areas.filter((a) => q.includes(a.name.toLowerCase()) || q.includes(a.khmer))
  const place = mentioned[0] ? placeOf(mentioned[0]) : current
  const words = (c: (typeof categories)[number]) => [c.one, c.many, c.id, km[c.one], ...(c.id === "coffee" ? ["cafe", "កាហ្វេ"] : []), ...(c.id === "salon" ? ["barber", "កាត់សក់"] : [])]
  const category = categories.find((c) => words(c).some((w) => q.includes(w)))?.id ?? currentCategory
  const say = (text: string, sources: string[], link?: Message["link"]): Message => ({ from: "domroy", text, sources, link })
  const has = (...w: string[]) => w.some((x) => q.includes(x))

  const from = { profile: tr("Area profile"), places: tr("Map places"), counts: tr("Street counts"), listings: tr("Property listings") }
  const analysisLink = { label: tr("See the analysis"), route: "/analysis" }

  if (has("highest", "best area", "which area", "where should", "top area", "rank", "ខ្ពស់ជាងគេ", "តំបន់ណា", "កន្លែងណា", "ល្អជាងគេ")) {
    const top = areas.map((a) => analyze(placeOf(a), category, undefined, listings)).sort((a, b) => b.score - a.score).slice(0, 3)
    const ranking = top.map((x) => `${localName(x.place)} (${x.score})`).join(", ")
    return say(tr("For a {0}, the highest scores within 1 km are {1}. {2} leads with demand at {3} and access at {4}.", top[0].category.one, ranking, localName(top[0].place), top[0].demand, top[0].access), [from.profile, from.places], { label: tr("Compare areas"), route: "/compare" })
  }
  if (mentioned.length > 1 || (has("compare", " vs ", "versus", "better", "ប្រៀបធៀប", "ល្អជាង") && mentioned.length && current)) {
    const pair = (mentioned.length > 1 ? mentioned.slice(0, 2).map((a) => placeOf(a)) : [current!, place!]).map((p) => analyze(p, category, undefined, listings))
    const [a, b] = [...pair].sort((x, y) => y.score - x.score)
    const nameA = localName(a.place), nameB = localName(b.place)
    return say(a.score === b.score
      ? tr("{0} and {1} both score {2} for a {3}. Competitors: {4} in {0} and {5} in {1}.", nameA, nameB, a.score, a.category.one, a.competitors.length, b.competitors.length)
      : tr("{0} scores {1} and {2} scores {3} for a {4}. Demand is {5} against {6}, and competitors number {7} against {8}.", nameA, a.score, nameB, b.score, a.category.one, a.demand, b.demand, a.competitors.length, b.competitors.length), [from.profile, from.places], { label: tr("Compare areas"), route: "/compare" })
  }
  if (!place) return say(tr("Choose a location first, or name an area such as BKK1 or Toul Kork, and ask again."), [], { label: tr("Open the map"), route: "/explore" })

  const a = analyze(place, category, undefined, listings)
  const name = localName(place)
  if (has("competitor", "competition", "rival", "closest", "how many", "ប្រកួតប្រជែង", "គូប្រជែង")) {
    const closest = a.competitors.slice(0, 3).map((c) => tr("{0} ({1} m, rated {2})", c.name, c.meters, c.rating)).join(", ")
    return say(a.competitors.length
      ? tr("Competitors for a {0} in {1}: {2}, and {3} are direct. The closest are {4}.", a.category.one, name, a.competitors.length, a.direct, closest)
      : tr("I found no competing {0} inside this area.", a.category.many), [from.places], { label: tr("See competitors"), route: "/competitors" })
  }
  if (has("busy", "busiest", "time", "hour", "footfall", "people pass", "traffic", "មមាញឹក", "ម៉ោង", "ពេលណា")) {
    const quiet = a.footfall.reduce((m, f) => (f.people < m.people ? f : m))
    return say(tr("Streets in {0} are busiest at {1}, with about {2} people passing an hour. The quietest hour counted is {3}.", name, a.peak.hour, a.peak.people, quiet.hour), [from.counts], analysisLink)
  }
  if (has("rent", "property", "properties", "buy", "sale", "listing", "price", "budget", "ជួល", "អចលនទ្រព្យ", "ទិញ", "លក់", "តម្លៃ", "ថវិកា")) {
    const cheapest = [...a.properties].sort((x, y) => x.price - y.price).slice(0, 3).map((l) => `${tr(l.title)}, ${money(l.price)} ${priceOf(l).per}`).join("; ")
    return say(cheapest ? tr("Properties listed inside this area: {0}. {1}.", a.properties.length, cheapest) : tr("No property is listed inside this area right now. Try a wider radius."), [from.listings], { label: tr("Open the marketplace"), route: "/marketplace" })
  }
  if (has("risk", "weak", "problem", "bad", "concern", "avoid", "ហានិភ័យ", "ចំណុចខ្សោយ", "បញ្ហា")) return say(a.weaknesses.join(" "), [from.profile, from.places], analysisLink)
  if (has("who live", "customer", "resident", "student", "office worker", "population", "អតិថិជន", "អ្នករស់នៅ", "សិស្ស", "ប្រជាជន")) {
    const groups = a.people.map((p) => `${tr(p.group)} ${p.value}`).join(", ")
    return say(tr("Scores out of 100 in {0}: {1}. These are scores, not head counts.", name, groups), [from.profile], analysisLink)
  }
  if (has("score", "good", "fit", "suit", "open", "should i", "why", "strength", "demand", "access", "ពិន្ទុ", "ស័ក្តិសម", "សមស្រប", "បើក", "ហេតុអ្វី", "ចំណុចខ្លាំង", "តម្រូវការ", "ល្អ"))
    return say(tr("{0} scores {1} out of 100 for a {2}: {3}. Demand is {4}, access is {5} and room to compete is {6}. {7}", name, a.score, a.category.one, a.verdict.toLowerCase(), a.demand, a.access, a.room, a.weaknesses[0]), [from.profile, from.places], analysisLink)
  return say(tr("I don't have data for that. I can answer questions about scores, competitors, busy times, customers, properties and risks for an area."), [])
}
