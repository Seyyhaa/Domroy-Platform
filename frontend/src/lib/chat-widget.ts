import { useSyncExternalStore } from "react"
import type { MapFocus } from "./store"

/** Shared by the floating chat, the "Ask Meakea" panel and Explore Map, so only one of them is open at a time. */
type Widget = { open: boolean; sidePanel: boolean; focus: MapFocus | null }

let widget: Widget = { open: false, sidePanel: false, focus: null }
const closed = widget
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export function setWidget(change: Partial<Widget>) {
  widget = { ...widget, ...change }
  listeners.forEach((fn) => fn())
}
export const useWidget = () => useSyncExternalStore(subscribe, () => widget, () => closed)
/** Explore Map takes the spot the assistant asked to show, once. */
export function takeFocus() {
  const { focus } = widget
  if (focus) setWidget({ focus: null })
  return focus
}
