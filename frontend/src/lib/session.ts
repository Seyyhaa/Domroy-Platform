import { useSyncExternalStore } from "react"
import { getState, update } from "./store"

// UI-only mock session (no real authentication). Signed in by default for the demo, matching Figma Make.
export const DEMO_USER = { name: "Sokha Dara", email: "sokha@example.com" }

const KEY = "domroy-signed-in"
const listeners = new Set<() => void>()

function read() {
  try { return localStorage.getItem(KEY) !== "false" } catch { return true }
}

// Sync initial user state into store when signed in by default
if (typeof window !== "undefined" && read() && !getState().user) {
  update({ user: DEMO_USER })
}

export function setSignedIn(v: boolean) {
  try { localStorage.setItem(KEY, String(v)) } catch { /* ignore storage restrictions */ }
  update({ user: v ? (getState().user ?? DEMO_USER) : null })
  listeners.forEach((l) => l())
}

export function useSignedIn() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => Boolean(getState().user) || read(),
    () => true,
  )
}
