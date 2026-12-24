"use client"

import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"
import { LuMessageCircle, LuX } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { setWidget, useWidget } from "@/lib/chat-widget"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { AssistantChat } from "./assistant"

/** The round button. Explore Map puts it with its own map controls. */
export function ChatLauncher({ className }: { className?: string }) {
  return (
    <button type="button" data-chat-launcher onClick={() => setWidget({ open: true })} aria-label={tr("Chat with Domroy")} title={tr("Chat with Domroy")}
      className={cn("on-navy grid place-items-center border border-sky/40 bg-blue text-sky shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)] transition-colors hover:border-sky hover:text-white", className)}>
      <LuMessageCircle className="size-5" aria-hidden="true" />
    </button>
  )
}

/** The conversation. It fills the screen on phones. */
function ChatWindow() {
  const box = useRef<HTMLElement>(null)
  const close = () => {
    setWidget({ open: false })
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-chat-launcher]")?.focus())
  }
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])
  return (
    <aside ref={box} tabIndex={-1} data-lenis-prevent aria-label={tr("Ask Domroy")} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close() } }}
      className="no-print fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg text-ink outline-none sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(600px,calc(100dvh-6rem))] sm:w-[388px] sm:rounded-lg sm:border sm:border-line sm:shadow-[0_24px_64px_-24px_rgb(0_0_0/0.45)]">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line pr-2 pl-4">
        <h2 className="flex items-center gap-2 text-base font-bold"><LuMessageCircle className="size-4.5 text-link" aria-hidden="true" />{tr("Ask Domroy")}</h2>
        <Button variant="icon" aria-label={tr("Close chat")} onClick={close}><LuX className="size-4.5" /></Button>
      </div>
      <AssistantChat className="flex-1" />
    </aside>
  )
}

/** On every page except where people sign in or fill in a form. Explore Map has its own button. */
export function FloatingChat() {
  const pathname = usePathname()
  const { open } = useWidget()
  if (/^\/(sign-in|sign-up|assistant)(\/|$)|^\/my-properties\/(new|.+\/edit)$/.test(pathname)) return null
  if (open) return <ChatWindow />
  return pathname === "/explore" ? null : <ChatLauncher className="no-print fixed right-4 bottom-4 z-[35] size-13 rounded-full" />
}
