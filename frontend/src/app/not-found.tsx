import { tr } from "@/lib/i18n"
import type { Metadata } from "next"
import { LinkButton } from "@/components/ui/button"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{tr("Page not found")}</h1>
        <p className="mt-2 mb-8 text-muted">{tr("This address doesn't match any page. It may have moved.")}</p>
        <LinkButton href="/">{tr("Go to the homepage")}</LinkButton>
      </div>
    </main>
  )
}
