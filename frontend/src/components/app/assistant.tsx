import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { LuSend } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { answer, suggestions } from "@/data/assistant"
import { categoryById, radiusLabel } from "@/data/engine"
import { allListings, getState, placeName, update, useStore } from "@/lib/store"
import { toPath } from "@/lib/routes"
import { cn } from "@/lib/utils"
import { textLink } from "./parts"

export function AssistantChat({ className }: { className?: string }) {
  const { chat, place, category, language } = useStore()
  const [text, setText] = useState("")
  const [thinking, setThinking] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => { const box = end.current?.parentElement; if (box) box.scrollTop = box.scrollHeight }, [chat, thinking])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const ask = (question: string) => {
    if (!question.trim() || thinking) return
    update((s) => ({ chat: [...s.chat, { from: "you" as const, text: question.trim() }].slice(-40) }))
    setText("")
    setThinking(true)
    timer.current = window.setTimeout(() => {
      const s = getState()
      update({ chat: [...s.chat, answer(question, s.place, s.category, allListings(s))] })
      setThinking(false)
    }, 500)
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 text-[15px]">
        <p>{place ? <><strong className="font-semibold">{placeName(place, language)}</strong><span className="text-muted">, {radiusLabel(place)}, {tr(categoryById(category).one)}</span></> : tr("No location selected")}</p>
        <Link href="/explore" className={cn(textLink, "shrink-0")}>{tr("Change")}</Link>
      </div>
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4" aria-live="polite">
        {!chat.length && <p className="text-muted">{tr("Ask about the selected location. Answers use sample data only, and I'll say when I don't have the number.")}</p>}
        {chat.map((m, i) => (
          <div key={i} className={cn("max-w-[88%] rounded-lg px-4 py-3 text-[15px]", m.from === "you" ? "justify-self-end bg-blue text-white [color-scheme:dark]" : "justify-self-start border border-line bg-panel")}>
            <p>{m.text}</p>
            {!!m.sources?.length && <p className="mt-2 text-sm text-muted">{tr("Sources: {0}", m.sources.join(", "))}</p>}
            {m.link && <Link href={toPath(m.link.route)} className={cn(textLink, "mt-2 inline-block")}>{m.link.label}</Link>}
          </div>
        ))}
        {thinking && <p className="skeleton w-fit px-4 py-3 text-[15px]">{tr("Checking the data")}</p>}
        <div ref={end} />
      </div>
      <div className="border-t border-line p-4">
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
          {suggestions.map((s) => <button key={s} type="button" onClick={() => ask(tr(s))} className="min-h-8 shrink-0 rounded-md border border-line bg-panel/40 px-3 text-xs font-medium text-muted transition-colors hover:border-link hover:text-ink">{tr(s)}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={(e: { preventDefault: () => void }) => { e.preventDefault(); ask(text) }}>
          <input aria-label={tr("Your question")} value={text} onChange={(e: { target: { value: string } }) => setText(e.target.value)} placeholder={tr("Ask about this location")} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 placeholder:text-muted" />
          <Button type="submit" aria-label={tr("Send")} className="px-4"><LuSend className="size-5" /></Button>
        </form>
        {chat.length > 0 && <button type="button" onClick={() => update({ chat: [] })} className="mt-2 min-h-9 text-sm text-muted hover:text-ink">{tr("Clear chat")}</button>}
      </div>
    </div>
  )
}
