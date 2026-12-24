import type { Language } from "@/lib/i18n"
import { useSyncExternalStore } from "react"

/** Choices kept in this browser. No data about places or listings belongs here: that comes from the API. */
export type State = {
  theme: "system" | "light" | "dark"
  language: Language
  sidebar: boolean
  /** Ids of the Sangkats on the Compare screen. */
  compareSangkats: string[]
}

/** Tonle Basak, Boeng Keng Kang Ti Muoy and Tuol Sangke. */
const initial: State = { theme: "system", language: "en", sidebar: true, compareSangkats: ["sk-120101", "sk-120102", "sk-120702"] }

const KEY = "domroy-v1"
/** Older versions also saved invented reports and listings here. Only the choices above are read back. */
function saved(): Partial<State> {
  const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<State>
  return Object.fromEntries(Object.entries(all).filter(([key]) => Object.hasOwn(initial, key)))
}
let state = initial
if (typeof window !== "undefined") try { state = { ...initial, ...saved() } } catch { /* start with the defaults */ }

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const getState = () => state

/** Returns false when the browser could not keep the change for the next visit. */
export function update(change: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof change === "function" ? change(state) : change) }
  listeners.forEach((fn) => fn())
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true } catch { return false }
}
/** The server renders the defaults. The browser swaps in the saved choices right after the page loads. */
export const useStore = () => useSyncExternalStore(subscribe, getState, () => initial)
