import { useSyncExternalStore } from "react"
import type { LayerId } from "@/workspace/layers"

/** An area and map layer the chat can open on Explore Map. */
export type MapFocus = { hexId: string; layer: LayerId }
export type ChatMessage = {
  from: "you" | "domroy"; text: string; sources?: string
  listings?: { id: string; title: string; price: string; demo: boolean }[]
  focus?: MapFocus
}
/** Kept until the page is reloaded, and never saved in the browser. */
type Widget = { open: boolean; focus: MapFocus | null; hexId: string | null; messages: ChatMessage[] }

let widget: Widget = { open: false, focus: null, hexId: null, messages: [] }
const closed = widget
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export const getWidget = () => widget
export function setWidget(change: Partial<Widget>) {
  widget = { ...widget, ...change }
  listeners.forEach((fn) => fn())
}
export const addMessage = (message: ChatMessage) => setWidget({ messages: [...widget.messages, message].slice(-40) })
export const useWidget = () => useSyncExternalStore(subscribe, () => widget, () => closed)
