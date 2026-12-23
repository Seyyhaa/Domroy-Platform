"use client"

import { tr } from "@/lib/i18n"
import { useSyncExternalStore, type ReactNode } from "react"

const never = () => () => {}

/**
 * Workspace pages read reports, projects and drafts saved in this browser, which the server can't see.
 * They wait for the browser and show this outline until then.
 */
export function ClientReady({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(never, () => true, () => false)
  if (ready) return children
  return (
    <div role="status" aria-label={tr("Loading")} className="flex h-dvh bg-bg">
      <div className="hidden w-72 border-r border-line lg:block" />
      <div className="flex-1 space-y-6 p-8 pt-24">
        <div className="skeleton h-9 w-56" />
        <div className="skeleton h-40 max-w-6xl" />
        <div className="skeleton h-64 max-w-6xl" />
      </div>
    </div>
  )
}
