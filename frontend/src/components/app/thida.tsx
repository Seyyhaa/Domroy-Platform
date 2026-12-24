"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { LuSend, LuX } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { tr } from "@/lib/i18n"
import { showOnMap } from "@/lib/map-link"
import { ask, checkAi, clearThida, openThida, useThida, type Message } from "@/lib/thida-chat"
import { update, useStore } from "@/lib/store"
import { useMedia } from "@/lib/use-media"
import { useMove } from "@/lib/use-move"
import { cn } from "@/lib/utils"
import { ThidaPicture } from "./thida-picture"

const suggestions = ["Top 5 places for a new clinic", "Where should a new school go?", "Where is there room for a coffee shop?", "Tell me about Sen Sok", "Where does your data come from?"]
const link = "font-semibold text-link underline decoration-line underline-offset-4 hover:decoration-current"

/** Goes to a page, or moves the map when it is already open. On phones the chat makes room for it. */
function Go({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const pathname = usePathname()
  const roomy = useMedia("(min-width: 640px)")
  return (
    <Link href={href} className={className} onClick={(e) => {
      if (!roomy) openThida(false)
      if (pathname === "/explore" && href.startsWith("/explore?")) { e.preventDefault(); showOnMap(href) }
    }}>{children}</Link>
  )
}

function Answer({ message: m }: { message: Extract<Message, { from: "thida" }> }) {
  return (
    <div className="flex max-w-[94%] items-end gap-2">
      <ThidaPicture className="size-7" />
      <div lang={m.language} className="min-w-0 rounded-2xl rounded-bl-sm border border-line bg-panel px-4 py-3 text-[15px]">
        <div className="grid gap-2">{m.lines.map((line) => <p key={line}>{line}</p>)}</div>
        {!!m.items?.length && (
          <ul className="mt-3 grid gap-1.5">
            {m.items.map((i) => (
              <li key={i.href}>
                <Go href={i.href} className="block rounded-lg border border-line bg-bg px-3 py-2 transition-colors hover:border-link">
                  <span className="block font-semibold">{i.title}</span><span className="block text-sm text-muted tabular-nums">{i.detail}</span>
                </Go>
              </li>
            ))}
          </ul>
        )}
        {m.link && <p className="mt-3"><Go href={m.link.href} className={link}>{m.link.label}</Go></p>}
        {m.source && <p className="mt-2 text-xs text-muted">{m.source}</p>}
      </div>
    </div>
  )
}

export function ThidaChat({ className }: { className?: string }) {
  const { messages, thinking, ai } = useThida()
  const [text, setText] = useState("")
  const [slow, setSlow] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { void checkAi() }, [])
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [messages, thinking])
  /* The free API host sleeps when nobody visits, and the first answer then takes about a minute. */
  useEffect(() => {
    if (!thinking) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => { window.clearTimeout(timer); setSlow(false) }
  }, [thinking])

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div ref={list} data-lenis-prevent className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain p-4" aria-live="polite">
        <div className="flex max-w-[94%] items-end gap-2">
          <ThidaPicture className="size-7" />
          <p className="rounded-2xl rounded-bl-sm border border-line bg-panel px-4 py-3 text-[15px]">{tr("Hi! I'm Thida. Tell me what you'd like to open, or ask me about any area in Phnom Penh. I only use Domroy's open data, so if I don't know, I'll say so.")}</p>
        </div>
        {ai && <p className="pl-9 text-xs text-muted">{tr(ai === "gemini"
          ? "AI answers are written by Gemini from Google, using Domroy's data. Google may read and use what you write, so please don't share private details."
          : ai === "deepseek"
          ? "Thida is your AI assistant."
          : "AI answers are written by Claude from Anthropic, using Domroy's data. Please don't share private details.")}</p>}
        {messages.map((m, i) => (m.from === "you"
          ? <p key={i} className="on-navy max-w-[86%] justify-self-end rounded-2xl rounded-br-sm bg-blue px-4 py-3 text-[15px] break-words text-white">{m.text}</p>
          : <Answer key={i} message={m} />))}
        {thinking && <p className="flex items-end gap-2 text-sm text-muted"><ThidaPicture className="size-7" /><span className="py-1">{slow ? tr(ai ? "I'm still looking it up. One moment, please!" : "The server is waking up. One moment, please!") : tr("Thida is checking the data...")}</span></p>}
      </div>
      <div className="border-t border-line p-3">
        <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto pb-1">
          {suggestions.map((s) => <button key={s} type="button" disabled={thinking} onClick={() => void ask(tr(s))} className="min-h-9 shrink-0 rounded-md border border-line px-3 text-xs font-medium text-muted transition-colors hover:border-link hover:text-ink">{tr(s)}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (thinking) return; void ask(text); setText("") }}>
          <input aria-label={tr("Your question")} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Ask Thida...")} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 placeholder:text-muted" />
          <Button type="submit" aria-label={tr("Send")} className="px-4"><LuSend className="size-5" /></Button>
        </form>
        {messages.length > 0 && <button type="button" onClick={clearThida} className="mt-1 min-h-8 text-xs text-muted hover:text-ink">{tr("Clear chat")}</button>}
      </div>
    </div>
  )
}

/** Pages where Thida has her own place, or would only be in the way. */
const elsewhere = /^\/(assistant|sign-in|sign-up)(\/|$)/

/** Her picture in the corner of every page. It opens the chat. Both can be dragged to another place, which this browser remembers. */
export function FloatingThida() {
  const pathname = usePathname()
  const { open } = useThida()
  const roomy = useMedia("(min-width: 640px)")
  const { thidaSpot, thidaChatSpot } = useStore()
  /* Her picture stays below the top bar, which would cover it. */
  const picture = useMove<HTMLButtonElement>({ spot: thidaSpot, onMove: (spot) => update({ thidaSpot: spot }), top: 72 })
  /* The chat opens where her picture is, until it is moved itself. */
  const chat = useMove<HTMLElement>({ spot: thidaChatSpot ?? thidaSpot, onMove: (spot) => update({ thidaChatSpot: spot }) })
  const { box: button } = picture
  const { box } = chat
  const hidden = elsewhere.test(pathname)
  const map = pathname === "/explore"

  useEffect(() => { if (open) box.current?.focus({ preventScroll: true }) }, [open, box])
  /* On phones the open chat fills the screen, so the page behind it must not scroll. */
  useEffect(() => {
    if (!open || roomy || hidden) return
    const before = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = before }
  }, [open, roomy, hidden])
  const close = () => { openThida(false); requestAnimationFrame(() => button.current?.focus()) }

  if (hidden) return null
  if (!open) return (
    <button
      ref={button} type="button" onClick={() => openThida(true)} aria-label={tr("Chat with Thida")} title={tr("Chat with Thida")}
      {...picture.handle} onKeyDown={picture.onKeyDown} style={picture.style}
      className={cn(
        "no-print fixed right-4 touch-none rounded-full border-2 border-bg bg-bg shadow-[0_10px_28px_-10px_rgb(0_0_0/0.55)] transition-[scale] select-none hover:scale-105 [-webkit-touch-callout:none]",
        /* Once moved, she can also be on top of the sheet that the map has on phones. */
        picture.style ? "z-30" : "z-[25]", picture.moving && "cursor-grabbing",
        /* On the map she sits above the zoom buttons, or above the sheet on phones. */
        map ? "bottom-[432px] lg:right-[406px] lg:bottom-[196px]" : "bottom-4",
      )}
    >
      <ThidaPicture className="size-14" />
    </button>
  )
  return (
    <aside
      ref={box} tabIndex={-1} aria-label={tr("Chat with Thida")} onKeyDown={(e) => { if (e.key === "Escape") close() }} style={roomy ? chat.style : undefined}
      className="no-print fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg text-ink outline-none sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(620px,calc(100dvh-6rem))] sm:w-[384px] sm:rounded-2xl sm:border sm:border-line sm:shadow-[0_24px_64px_-24px_rgb(0_0_0/0.5)]"
    >
      <div
        {...(roomy ? chat.handle : {})}
        className={cn("flex shrink-0 items-center gap-3 border-b border-line py-2.5 pr-2 pl-4 sm:touch-none sm:select-none", chat.moving ? "sm:cursor-grabbing" : "sm:cursor-grab")}
      >
        <ThidaPicture className="size-10" />
        <div className="min-w-0 flex-1"><h2 className="text-base leading-tight font-bold">{tr("Thida")}</h2><p className="truncate text-xs text-muted">{tr("Domroy's AI guide, using open data only")}</p></div>
        <Button variant="icon" aria-label={tr("Close chat")} onClick={close}><LuX className="size-4.5" /></Button>
      </div>
      <ThidaChat className="flex-1" />
    </aside>
  )
}

/** The full page at /assistant. */
export function ThidaPage() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-3xl flex-col px-4 py-4 sm:px-8 sm:py-6">
      <header className="mb-4 flex items-center gap-4">
        <ThidaPicture className="size-14" />
        <div className="min-w-0"><h1 className="text-2xl font-bold">{tr("Thida")}</h1><p className="text-sm text-muted">{tr("Domroy's AI guide, using open data only")}</p></div>
      </header>
      <ThidaChat className="flex-1 overflow-hidden rounded-lg border border-line bg-bg" />
    </div>
  )
}
