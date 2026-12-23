import { getLanguage, type Language } from "@/lib/i18n"
import { useSyncExternalStore } from "react"
import { areas, localName, placeOf, sampleListings, type CategoryId, type Listing, type Place } from "@/data/engine"

export type Report = { id: string; title: string; place: Place; category: CategoryId; budget?: number; status: "Saved" | "Shared" | "Draft"; created: string }
export type ItemRef = { kind: "report" | "property" | "area"; id: string; place?: Place }
export type Project = { id: string; name: string; items: ItemRef[]; created: string }
export type Search = { id: string; label: string; route: string; placeId?: string }
/** A spot on the real map. */
export type MapFocus = { lat: number; lng: number; label: string }
export type Message = { from: "you" | "domroy"; text: string; sources?: string[]; link?: { label: string; route: string }; listingIds?: string[]; focus?: MapFocus; offline?: boolean }
export type ListingDraft = { title: string; type: string; deal: string; price: string; size: string; description: string; features: string; areaId: string; x: number; y: number; photos: string[]; agent: string; contact: string }

export type State = {
  user: { name: string; email: string } | null
  theme: "system" | "light" | "dark"
  language: Language
  notifications: { reports: boolean; listings: boolean; tips: boolean }
  sidebar: boolean
  place: Place | null
  category: CategoryId
  budget: string
  analyzed: { place: Place; category: CategoryId; budget?: number } | null
  compare: string[]
  reports: Report[]
  projects: Project[]
  savedAreas: Place[]
  savedProperties: string[]
  myListings: Listing[]
  /** Everyone else's listings from the API. Null while the sample data is in use. Never saved in the browser. */
  remote: Listing[] | null
  /** Listings deleted here that the API still has to delete */
  pendingDeletes: string[]
  draft: ListingDraft | null
  recent: Search[]
  chat: Message[]
  enquiries: { listingId: string; message: string; sent: string }[]
}

const area = (id: string) => placeOf(areas.find((a) => a.id === id)!)
const initial = (): State => ({
  user: null, theme: "system", language: "en", notifications: { reports: true, listings: true, tips: false }, sidebar: true,
  place: area("bkk1"), category: "coffee", budget: "", analyzed: null, compare: ["bkk1", "toul-kork", "chroy-changvar"],
  reports: [
    { id: "sample", title: "Coffee shop in BKK1", place: area("bkk1"), category: "coffee", status: "Saved", created: "2026-12-21" },
    { id: "sample2", title: "Pharmacy in Toul Kork", place: area("toul-kork"), category: "pharmacy", status: "Shared", created: "2026-12-18" },
    { id: "sample3", title: "Gym in Olympic", place: area("olympic"), category: "gym", budget: 1200, status: "Draft", created: "2026-12-15" },
  ],
  projects: [{ id: "first", name: "First coffee shop", created: "2026-12-21", items: [{ kind: "report", id: "sample" }, { kind: "property", id: "p4" }] }],
  savedAreas: [], savedProperties: [], myListings: [], remote: null, pendingDeletes: [], draft: null, recent: [], chat: [], enquiries: [],
})

const KEY = "domroy-v1"
/** What the server renders. The browser swaps in saved data right after the page loads. */
const serverState = initial()
let state: State = initial()
if (typeof window !== "undefined") try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") } } catch { /* start with the sample state */ }

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const getState = () => state

/** Returns false when the browser could not keep the change for the next visit. */
export function update(change: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof change === "function" ? change(state) : change) }
  listeners.forEach((fn) => fn())
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, remote: undefined })); return true } catch { return false }
}
export const resetAll = () => update({ ...initial(), remote: state.remote, pendingDeletes: state.pendingDeletes, user: state.user, theme: state.theme, language: state.language })
export const useStore = () => useSyncExternalStore(subscribe, getState, () => serverState)

export const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }
/* Khmer month names are written out because not every browser knows them. */
const khmerMonths = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"]
export const dateLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  if (getLanguage() === "km") return `${d} ${khmerMonths[m - 1]} ${y}`
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export const allListings = (s: State) => [...s.myListings, ...(s.remote ?? sampleListings)]
export const placeName = (p: { name: string; khmer?: string }, language: State["language"]) => (language === "km" ? localName(p) : p.name)
export const addRecent = (item: Search) => update((s) => ({ recent: [item, ...s.recent.filter((r) => r.id !== item.id)].slice(0, 6) }))
export const selectPlace = (place: Place) => {
  addRecent({ id: place.id, label: place.name, route: "/explore", placeId: place.id })
  update({ place })
}
export const toggleSavedArea = (place: Place) =>
  update((s) => ({ savedAreas: s.savedAreas.some((a) => a.id === place.id) ? s.savedAreas.filter((a) => a.id !== place.id) : [place, ...s.savedAreas] }))
export const toggleSavedProperty = (id: string) =>
  update((s) => ({ savedProperties: s.savedProperties.includes(id) ? s.savedProperties.filter((x) => x !== id) : [id, ...s.savedProperties] }))
