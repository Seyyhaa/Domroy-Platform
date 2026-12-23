"use client"

import { tr } from "@/lib/i18n"
import { usePathname } from "next/navigation"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { LuMessageCircle, LuSparkles, LuX } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { setWidget, useWidget } from "@/lib/chat-widget"
import { useMedia } from "@/lib/use-media"
import { cn } from "@/lib/utils"
import { AssistantChat } from "./assistant"

/** The round button. Explore Map puts it inside its own column of map controls. */
export function ChatLauncher({ className, onOpen }: { className?: string; onOpen?: () => void }) {
  return (
    <button
      type="button"
      data-chat-launcher
      onClick={() => { onOpen?.(); setWidget({ open: true }) }}
      aria-label={tr("Chat with Domroy")}
      title={tr("Chat with Domroy")}
      className={cn("on-navy grid place-items-center border border-sky/40 bg-blue text-sky shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)] transition-colors hover:border-sky hover:text-white", className)}
    >
      <LuMessageCircle className="size-5" aria-hidden="true" />
    </button>
  )
}

/** Header and conversation. The caller decides where it sits. */
export function ChatWindow({ className, compact }: { className?: string; compact?: boolean }) {
  const box = useRef<HTMLElement>(null)
  const close = () => {
    setWidget({ open: false })
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-chat-launcher]")?.focus())
  }
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])
  return (
    <aside
      ref={box}
      tabIndex={-1}
      data-chat-window
      data-lenis-prevent
      aria-label={tr("AI assistant")}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close() } }}
      className={cn("no-print flex flex-col overflow-hidden border-line bg-bg text-ink outline-none", className)}
    >
      <div className={cn("flex shrink-0 items-center justify-between border-b border-line pl-4 pr-2", compact ? "h-12" : "h-14")}>
        <h2 className="flex items-center gap-2 text-base font-bold"><LuSparkles className="size-4 text-link" aria-hidden="true" />{tr("AI Assistant")}</h2>
        <Button variant="icon" aria-label={tr("Close chat")} onClick={close}><LuX className="size-4.5" /></Button>
      </div>
      <AssistantChat className="flex-1" compact={compact} />
    </aside>
  )
}

const GAP = 12
type Spot = { right: number; bottom: number }

/** Moves a box in the bottom-right corner until it covers none of the map controls on the page. */
export function avoid(size: { width: number; height: number }, start: Spot, view: { width: number; height: number }, obstacles: { left: number; top: number; right: number; bottom: number }[]): Spot {
  let { right, bottom } = start
  for (let i = 0; i <= obstacles.length; i++) {
    const box = { left: view.width - right - size.width, right: view.width - right, top: view.height - bottom - size.height, bottom: view.height - bottom }
    const hit = obstacles.find((o) => o.left < box.right + GAP && o.right > box.left - GAP && o.top < box.bottom + GAP && o.bottom > box.top - GAP)
    if (!hit) break
    const beside = view.width - hit.left + GAP
    if (view.width - beside - size.width >= GAP) right = beside
    else bottom = view.height - hit.top + GAP
  }
  return { right, bottom }
}

const START: Spot = { right: 16, bottom: 16 }
/** Pages where the chat has a place of its own, or would only be in the way. */
const elsewhere = /^\/(explore|assistant|sign-in|sign-up|forgot-password)(\/|$)/

/**
 * The chat button in the bottom-right corner of every other page.
 * Maps inside those pages scroll, so its place is worked out again whenever something moves.
 */
export function FloatingChat() {
  const pathname = usePathname()
  const { open, sidePanel } = useWidget()
  const roomy = useMedia("(min-width: 640px)")
  const box = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState(START)
  const hidden = elsewhere.test(pathname) || sidePanel
  const fullScreen = open && !roomy

  useLayoutEffect(() => {
    if (hidden || fullScreen) return
    let frame = 0
    const place = () => {
      frame = 0
      const el = box.current
      if (!el) return
      const obstacles = [...document.querySelectorAll("[data-map-controls]")].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.bottom > 0 && r.top < innerHeight)
      const next = avoid({ width: el.offsetWidth, height: el.offsetHeight }, START, { width: document.documentElement.clientWidth, height: innerHeight }, obstacles)
      setSpot((s) => (s.right === next.right && s.bottom === next.bottom ? s : next))
    }
    const soon = () => { frame ||= requestAnimationFrame(place) }
    place()
    const changes = new MutationObserver(soon)
    changes.observe(document.body, { childList: true, subtree: true })
    window.addEventListener("scroll", place, { capture: true, passive: true })
    window.addEventListener("resize", soon)
    return () => {
      cancelAnimationFrame(frame)
      changes.disconnect()
      window.removeEventListener("scroll", place, { capture: true })
      window.removeEventListener("resize", soon)
    }
  }, [hidden, fullScreen, open, pathname])

  /* On phones the open chat fills the screen, so no half-covered map is left behind it. */
  useEffect(() => {
    if (!fullScreen || hidden) return
    const before = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = before }
  }, [fullScreen, hidden])

  if (hidden) return null
  if (fullScreen) return <div className="fixed inset-0 z-50"><ChatWindow className="h-full" /></div>
  return (
    <div ref={box} className={cn("no-print fixed", open ? "z-40" : "z-[35]")} style={spot}>
      {open
        ? <ChatWindow className="h-[min(560px,calc(100dvh-7rem))] w-[380px] rounded-lg border shadow-[0_24px_64px_-24px_rgb(0_0_0/0.45)]" />
        : <ChatLauncher className="size-13 rounded-full" />}
    </div>
  )
}
