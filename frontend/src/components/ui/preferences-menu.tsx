import { useEffect, useRef, useState, type ReactNode } from "react"
import { LuCheck, LuChevronDown, LuMonitor, LuMoon, LuSun } from "react-icons/lu"
import { tr } from "@/lib/i18n"
import { update, useStore } from "@/lib/store"
import { useMedia } from "@/lib/use-media"
import { cn } from "@/lib/utils"
import { languages } from "./language-toggle"

const themes = [
  { value: "light", name: "Light", Icon: LuSun },
  { value: "dark", name: "Dark", Icon: LuMoon },
  { value: "system", name: "Same as device", Icon: LuMonitor },
] as const

/* Changing the language draws the page again, so the new button needs to know it should take focus back. */
let returnFocus = false

function Option({ on, onClick, lang, icon, children }: { on: boolean; onClick: () => void; lang?: string; icon: ReactNode; children: ReactNode }) {
  return (
    <button type="button" lang={lang} aria-pressed={on} onClick={onClick}
      className={cn("flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-[15px] text-ink transition-colors hover:bg-panel", on && "bg-panel font-semibold")}>
      <span className="grid w-6 shrink-0 place-items-center">{icon}</span>
      <span className="flex-1">{children}</span>
      {on && <LuCheck className="size-4 shrink-0 text-link" aria-hidden="true" />}
    </button>
  )
}

/** One button for language and theme. It shows the current flag and theme, and opens both lists. */
export function PreferencesMenu({ className, buttonClassName }: { className?: string; buttonClassName?: string }) {
  const { language, theme } = useStore()
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    /* A page can hold two of these, one per screen size. Only the visible one can take focus. */
    if (returnFocus && button.current?.offsetParent) {
      returnFocus = false
      button.current.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus() } }
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey) }
  }, [open])

  const { Flag } = languages.find((l) => l.value === language)!
  const dark = theme === "dark" || (theme === "system" && systemDark)
  const ThemeIcon = dark ? LuMoon : LuSun
  const heading = "px-3 pb-1 pt-2 text-[13px] font-semibold text-muted"

  return (
    <div ref={box} data-preferences className={cn("relative shrink-0", className)}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <button ref={button} type="button" aria-expanded={open} aria-label={tr("Language and theme")} title={tr("Language and theme")} onClick={() => setOpen(!open)}
        className={cn("inline-flex h-10 items-center gap-2 rounded-lg border border-line px-2 text-ink sm:px-2.5 transition-colors hover:bg-panel", buttonClassName)}>
        <Flag />
        <ThemeIcon className="size-4.5" aria-hidden="true" />
        <LuChevronDown className={cn("hidden size-4 text-muted transition-transform sm:block", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-lg border border-line bg-bg p-1.5 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.5)]">
          <div role="group" aria-label={tr("Language")}>
            <p className={heading}>{tr("Language")}</p>
            {languages.map(({ value, name, Flag: Icon }) => (
              <Option key={value} lang={value} on={language === value} icon={<Icon />}
                onClick={() => { returnFocus = language !== value; setOpen(false); update({ language: value }) }}>{name}</Option>
            ))}
          </div>
          <div role="group" aria-label={tr("Theme")} className="mt-1.5 border-t border-line pt-1.5">
            <p className={heading}>{tr("Theme")}</p>
            {themes.map(({ value, name, Icon }) => (
              <Option key={value} on={theme === value} icon={<Icon className="size-4.5" aria-hidden="true" />} onClick={() => update({ theme: value })}>{tr(name)}</Option>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
