import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Page({ title, text, action, children }: { title: string; text?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">{title}</h1>
          {text && <p className="mt-1 max-w-[64ch] text-muted">{text}</p>}
        </div>
        {action}
      </header>
      {children}
    </div>
  )
}
export function Panel({ title, action, className, children }: { title?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-lg border border-line bg-bg p-4 sm:p-6", className)}>
      {title && <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">{title}</h2>{action}</div>}
      {children}
    </section>
  )
}
export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-6 py-12 text-center">
      <p className="font-head text-lg font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-[44ch] text-muted">{text}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
export const textLink = "font-medium text-link underline decoration-line underline-offset-4 hover:decoration-current"
