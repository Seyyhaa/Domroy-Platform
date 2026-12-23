import { update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

/** Switches the whole site between English and Khmer. Each button is written in its own language. */
export function LanguageToggle({ className }: { className?: string }) {
  const { language } = useStore()
  return (
    <div role="group" aria-label="Language / ភាសា" className={cn("inline-flex shrink-0 rounded-lg border border-line p-0.5 text-[13px]", className)}>
      {([["en", "EN", "English"], ["km", "ខ្មែរ", "ខ្មែរ"]] as const).map(([value, label, name]) => (
        <button key={value} type="button" lang={value} aria-label={name} aria-pressed={language === value} onClick={() => update({ language: value })}
          className={cn("min-h-8 rounded-md px-2 transition-colors", language === value ? "bg-panel font-semibold text-ink" : "text-muted hover:text-ink")}>{label}</button>
      ))}
    </div>
  )
}
