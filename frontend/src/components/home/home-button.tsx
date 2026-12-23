import Link from "next/link"
import type { ComponentProps } from "react"

type Props = ComponentProps<typeof Link> & {
  variant?: "primary" | "ghost"
}

/** Primary = the single main action of a section (--acc bg, --deep text). */
export default function HomeButton({ variant = "primary", className = "", ...rest }: Props) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-[15px] font-semibold transition-colors duration-150"
  const styles =
    variant === "primary"
      ? "bg-acc text-deep hover:brightness-105 active:brightness-95 shadow-[0_8px_24px_-12px_var(--acc)]"
      : "border border-line text-ink hover:bg-panel"
  return <Link className={`${base} ${styles} ${className}`} {...rest} />
}
