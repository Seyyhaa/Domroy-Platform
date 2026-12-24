import { tr } from "@/lib/i18n"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { LuSend } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { askDomroy, suggestions } from "@/lib/chat"
import { addMessage, setWidget, useWidget, type MapFocus } from "@/lib/chat-widget"
import { useGo } from "@/lib/routes"
import { cn } from "@/lib/utils"

const textLink = "font-semibold text-link underline decoration-line underline-offset-4 hover:decoration-current"

export function AssistantChat({ className }: { className?: string }) {
  const { messages, hexId } = useWidget()
  const go = useGo()
  const pathname = usePathname()
  const [text, setText] = useState("")
  const [thinking, setThinking] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight }, [messages, thinking])

  const ask = async (input: string) => {
    const question = input.trim().slice(0, 500)
    if (!question || thinking) return
    addMessage({ from: "you", text: question })
    setText("")
    setThinking(true)
    addMessage(await askDomroy(question, hexId))
    setThinking(false)
  }
  const showOnMap = (focus: MapFocus) => {
    setWidget({ focus, open: false })
    if (pathname !== "/explore") go("/explore")
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div ref={list} className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4" aria-live="polite">
        {!messages.length && <p className="text-[15px] text-muted">{tr("Ask about Phnom Penh. Answers come from fixed rules and our open data, not from an AI model.")}</p>}
        {messages.map((m, i) => (
          <div key={i} className={cn("max-w-[88%] rounded-lg px-4 py-3 text-[15px]", m.from === "you" ? "justify-self-end bg-blue text-white on-navy" : "justify-self-start border border-line bg-panel")}>
            <p>{m.text}</p>
            {!!m.listings?.length && (
              <ul className="mt-3 grid gap-2">
                {m.listings.map((l) => (
                  <li key={l.id}>
                    <Link href={`/marketplace/${l.id}`} className="block rounded-lg border border-line bg-bg px-3 py-2 transition-colors hover:border-link">
                      <span className="block font-medium">{l.title}</span>
                      <span className="block text-sm text-muted">{l.price}{l.demo && ` · ${tr("Demo data")}`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {m.focus && <button type="button" onClick={() => showOnMap(m.focus!)} className={cn(textLink, "mt-2 inline-block")}>{tr("Show on map")}</button>}
            {m.sources && <p className="mt-2 text-xs text-muted">{tr("Sources: {0}", m.sources)}</p>}
          </div>
        ))}
        {thinking && <p className="skeleton w-fit px-4 py-3 text-[15px]">{tr("Checking the data")}</p>}
      </div>
      <div className="border-t border-line p-3">
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
          {suggestions.map((s) => <button key={s} type="button" onClick={() => void ask(tr(s))} className="min-h-8 shrink-0 rounded-md border border-line bg-panel/40 px-3 text-xs font-medium text-muted transition-colors hover:border-link hover:text-ink">{tr(s)}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(text) }}>
          <input aria-label={tr("Your question")} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Ask a question")} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 placeholder:text-muted" />
          <Button type="submit" aria-label={tr("Send")} className="px-4"><LuSend className="size-5" /></Button>
        </form>
      </div>
    </div>
  )
}
