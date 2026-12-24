import { update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { CambodiaFlag, UnitedKingdomFlag } from "./flags"

/** Each language is written in its own language. */
export const languages = [
  { value: "en", name: "English", Flag: UnitedKingdomFlag },
  { value: "km", name: "ខ្មែរ", Flag: CambodiaFlag },
] as const

/** Open language switch for the footer and Settings. Everywhere else uses PreferencesMenu. */
export function LanguageToggle({ className }: { className?: string }) {
  const { language } = useStore()
  return (
    <div role="group" aria-label="Language / ភាសា" className={cn("inline-flex w-fit shrink-0 rounded-lg border border-line p-0.5 text-[13px]", className)}>
      {languages.map(({ value, name, Flag }) => {
        const on = language === value
        return (
          <button key={value} type="button" lang={value} aria-pressed={on} onClick={() => update({ language: value })}
            className={cn("inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 transition-colors", on ? "bg-panel font-semibold text-ink ring-1 ring-link/50" : "text-muted hover:text-ink")}>
            <Flag />{name}
          </button>
        )
      })}
    </div>
  )
}
