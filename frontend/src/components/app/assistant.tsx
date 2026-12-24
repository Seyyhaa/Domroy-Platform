import { tr } from "@/lib/i18n"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { LuSend } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { suggestions } from "@/data/assistant"
import { categoryById, priceOf, radiusLabel } from "@/data/engine"
import { askDomroy } from "@/lib/chat"
import { setWidget } from "@/lib/chat-widget"
import { allListings, placeName, update, useStore, type MapFocus } from "@/lib/store"
import { toPath, useGo } from "@/lib/routes"
import { cn } from "@/lib/utils"
import { ListingPicture, textLink } from "./parts"

/** `compact` leaves more room for the conversation on phones, where it sits under the map. */
export function AssistantChat({ className, compact }: { className?: string; compact?: boolean }) {
  const state = useStore()
  const { chat, place, category, language } = state
  const go = useGo()
  const pathname = usePathname()
  const listings = allListings(state)
  const [text, setText] = useState("")
  const [thinking, setThinking] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { const box = end.current?.parentElement; if (box) box.scrollTop = box.scrollHeight }, [chat, thinking])

  const ask = (question: string) => {
    if (!question.trim() || thinking) return
    update((s) => ({ chat: [...s.chat, { from: "you" as const, text: question.trim() }].slice(-40) }))
    setText("")
    setThinking(true)
    /* The answer is kept even if this page closes first. */
    void askDomroy(question.trim().slice(0, 500)).then((reply) => {
      update((s) => ({ chat: [...s.chat, reply].slice(-40) }))
      setThinking(false)
    })
  }
  const showOnMap = (focus: MapFocus) => {
    setWidget({ focus, open: true })
    if (pathname !== "/explore") go("/explore")
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      {!compact && <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 text-[15px]">
        <p>{place ? <><strong className="font-semibold">{placeName(place, language)}</strong><span className="text-muted">, {radiusLabel(place)}, {tr(categoryById(category).one)}</span></> : tr("No location selected")}</p>
        <Link href="/explore" className={cn(textLink, "shrink-0")}>{tr("Change")}</Link>
      </div>}
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4" aria-live="polite">
        {!chat.length && <p className="text-muted">{tr("Hi, I'm Meakea. Ask about the selected location. Answers use sample data only, and I'll say when I don't have the number.")}</p>}
        {chat.map((m, i) => (
          <div key={i} className={cn("max-w-[88%] rounded-lg px-4 py-3 text-[15px]", m.from === "you" ? "justify-self-end bg-blue text-white on-navy" : "justify-self-start border border-line bg-panel")}>
            <p>{m.text}</p>
            {!!m.sources?.length && <p className="mt-2 text-sm text-muted">{tr("Sources: {0}", m.sources.join(", "))}</p>}
            {!!m.listingIds?.length && (
              <ul aria-label={tr("Suggested properties")} className="mt-3 grid gap-2">
                {m.listingIds.flatMap((id) => listings.find((l) => l.id === id) ?? []).map((l) => (
                  <li key={l.id}>
                    <Link href={`/marketplace/${l.id}`} className="flex items-center gap-3 rounded-lg border border-line bg-bg p-2 transition-colors hover:border-link">
                      <ListingPicture listing={l} className="size-12 shrink-0 rounded-md" />
                      <span className="min-w-0"><span className="block truncate font-medium">{tr(l.title)}</span><span className="block text-sm text-muted">{priceOf(l).price} {priceOf(l).per}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {m.link && <Link href={toPath(m.link.route)} className={cn(textLink, "mt-2 mr-4 inline-block")}>{m.link.label}</Link>}
            {m.focus && <button type="button" onClick={() => showOnMap(m.focus!)} className={cn(textLink, "mt-2 inline-block")}>{tr("Show on map")}</button>}
            {m.offline && <p className="mt-2 text-sm text-muted">{tr("The server didn't answer, so this comes from the sample data in your browser.")}</p>}
          </div>
        ))}
        {thinking && <p className="skeleton w-fit px-4 py-3 text-[15px]">{tr("Checking the data")}</p>}
        <div ref={end} />
      </div>
      <div className={cn("border-t border-line", compact ? "p-3" : "p-4")}>
        {!(compact && chat.length) && <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
          {suggestions.map((s) => <button key={s} type="button" onClick={() => ask(tr(s))} className="min-h-8 shrink-0 rounded-md border border-line bg-panel/40 px-3 text-xs font-medium text-muted transition-colors hover:border-link hover:text-ink">{tr(s)}</button>)}
        </div>}
        <form className="flex gap-2" onSubmit={(e: { preventDefault: () => void }) => { e.preventDefault(); ask(text) }}>
          <input aria-label={tr("Your question")} maxLength={500} value={text} onChange={(e: { target: { value: string } }) => setText(e.target.value)} placeholder={tr("Ask about this location")} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 placeholder:text-muted" />
          <Button type="submit" aria-label={tr("Send")} className="px-4"><LuSend className="size-5" /></Button>
        </form>
        {chat.length > 0 && !compact && <button type="button" onClick={() => update({ chat: [] })} className="mt-2 min-h-9 text-sm text-muted hover:text-ink">{tr("Clear chat")}</button>}
      </div>
    </div>
  )
}
