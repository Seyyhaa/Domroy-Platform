import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export function SampleTag({ className }: { className?: string }) {
  return (
    <span className={cn("inline-block whitespace-nowrap rounded-md border border-line px-2 py-0.5 text-[13px] text-muted", className)}>
      {tr("Sample data")}
    </span>
  )
}
