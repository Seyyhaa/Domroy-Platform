import { update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { CambodiaFlag, UnitedKingdomFlag } from "./flags"

const languages = [
  { value: "en", short: "EN", name: "English", Flag: UnitedKingdomFlag },
  { value: "km", short: "ខ្មែរ", name: "ខ្មែរ", Flag: CambodiaFlag },
] as const

/**
 * Switches the whole site between English and Khmer.
 * text: "none" shows flags only, "short" adds EN / ខ្មែរ on wide screens, "full" adds the language names.
 */
export function LanguageToggle({ text = "short", className }: { text?: "none" | "short" | "full"; className?: string }) {
  const { language } = useStore()
  return (
    <div role="group" aria-label="Language / ភាសា" className={cn("inline-flex w-fit shrink-0 rounded-lg border border-line p-0.5 text-[13px]", className)}>
      {languages.map(({ value, short, name, Flag }) => {
        const on = language === value
        return (
          <button key={value} type="button" lang={value} title={name} aria-label={name} aria-pressed={on} onClick={() => update({ language: value })}
            className={cn("inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 transition-colors", on ? "bg-panel font-semibold text-ink ring-1 ring-link/50" : "text-muted hover:text-ink")}>
            <Flag />
            {text !== "none" && <span className={cn(text === "short" && "hidden xl:inline")}>{text === "full" ? name : short}</span>}
          </button>
        )
      })}
    </div>
  )
}
