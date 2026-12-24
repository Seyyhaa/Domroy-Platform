import Link from "next/link"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[15px] font-semibold transition-all duration-150 disabled:pointer-events-none disabled:opacity-55",
  {
    variants: {
      variant: {
        /** Coral. One per section, for the main action only. */
        primary: "bg-acc px-6 text-deep shadow-[0_8px_24px_-12px_var(--acc)] hover:brightness-105 active:brightness-95",
        outline: "border border-line bg-bg px-4 text-ink hover:border-link hover:bg-panel/50",
        danger: "border border-acc/50 bg-acc/10 px-6 text-ink hover:bg-acc hover:text-deep",
        /** Only for what opens or uses Telegram. */
        telegram: "bg-telegram px-5 text-white shadow-[0_8px_24px_-12px_var(--telegram)] hover:brightness-90 active:brightness-85",
        ghost: "px-4 text-muted hover:bg-panel hover:text-ink",
        icon: "size-10 text-muted hover:bg-panel hover:text-ink",
      },
    },
    defaultVariants: { variant: "primary" },
  },
)

/** Same look as Button, for moving to another page. */
export function LinkButton({ className, variant, ...props }: ComponentProps<typeof Link> & VariantProps<typeof buttonVariants>) {
  return <Link className={cn(buttonVariants({ variant }), className)} {...props} />
}

export function Button({ className, variant, ...props }: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type="button" className={cn(buttonVariants({ variant }), className)} {...props} />
}
