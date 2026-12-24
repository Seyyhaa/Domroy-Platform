import { getLanguage, type Language } from "@/lib/i18n"
import type { Spot } from "@/lib/use-move"
import { useSyncExternalStore } from "react"
import { localName, type CategoryId, type Place } from "@/data/engine"

export type Report = { id: string; title: string; place: Place; category: CategoryId; type: { name: string; name_km?: string }; budget?: number; status: "Saved" | "Shared" | "Draft"; created: string }
export type ItemRef = { kind: "report" | "property" | "area"; id: string; place?: Place }
export type Project = { id: string; name: string; items: ItemRef[]; created: string }
export type Search = { id: string; label: string; route: string; place?: Place }

/** What a person chose or saved in this browser. Figures and listings are never kept here: they come from the API. */
export type State = {
  theme: "system" | "light" | "dark"
  language: Language
  notifications: { reports: boolean; listings: boolean; tips: boolean }
  sidebar: boolean
  /** Where Thida's picture and her chat were dragged to. Null is the usual corner. */
  thidaSpot: Spot | null
  thidaChatSpot: Spot | null
  place: Place | null
  category: CategoryId
  budget: string
  analyzed: { place: Place; category: CategoryId; budget?: number } | null
  compare: string[]
  reports: Report[]
  projects: Project[]
  savedAreas: Place[]
  savedProperties: string[]
  recent: Search[]
}

const initial: State = {
  theme: "system", language: "en", notifications: { reports: true, listings: true, tips: false }, sidebar: true, thidaSpot: null, thidaChatSpot: null,
  place: null, category: "coffee_shop", budget: "", analyzed: null, compare: ["bkk1", "toul-kork", "chroy-changvar"],
  reports: [], projects: [], savedAreas: [], savedProperties: [], recent: [],
}

const KEY = "domroy-v1"
/** Older versions saved invented reports, listings and map positions under the same key. Those are left out. */
function saved(): Partial<State> {
  const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<State> & { version?: number }
  const keep = all.version === 2 ? Object.keys(initial) : ["theme", "language", "sidebar", "notifications"]
  return Object.fromEntries(Object.entries(all).filter(([key]) => keep.includes(key)))
}
let state = initial
if (typeof window !== "undefined") try { state = { ...initial, ...saved() } } catch { /* start with nothing saved */ }

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const getState = () => state

/** Returns false when the browser could not keep the change for the next visit. */
export function update(change: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof change === "function" ? change(state) : change) }
  listeners.forEach((fn) => fn())
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, version: 2 })); return true } catch { return false }
}
export const resetAll = () => update({ ...initial, theme: state.theme, language: state.language })
/** The server renders the defaults. The browser swaps in the saved choices right after the page loads. */
export const useStore = () => useSyncExternalStore(subscribe, getState, () => initial)

export const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }
/* Khmer month names are written out because not every browser knows them. */
const khmerMonths = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"]
export const dateLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  if (getLanguage() === "km") return `${d} ${khmerMonths[m - 1]} ${y}`
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export const placeName = (p: { name: string; khmer?: string }, language: State["language"]) => (language === "km" ? localName(p) : p.name)
export const addRecent = (item: Search) => update((s) => ({ recent: [item, ...s.recent.filter((r) => r.id !== item.id)].slice(0, 6) }))
export const selectPlace = (place: Place) => {
  addRecent({ id: place.id, label: place.name, route: "/explore", place })
  update({ place })
}
export const toggleSavedArea = (place: Place) =>
  update((s) => ({ savedAreas: s.savedAreas.some((a) => a.id === place.id) ? s.savedAreas.filter((a) => a.id !== place.id) : [place, ...s.savedAreas] }))
export const toggleSavedProperty = (id: string) =>
  update((s) => ({ savedProperties: s.savedProperties.includes(id) ? s.savedProperties.filter((x) => x !== id) : [id, ...s.savedProperties] }))
