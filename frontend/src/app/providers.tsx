"use client"

import { useEffect, type ReactNode } from "react"
import { ToastProvider } from "@/components/ui/toast"
import { getState, useStore } from "@/lib/store"

/** Keeps <html data-theme> in step with the theme chosen in Settings. */
function ThemeSync() {
  const { theme } = useStore()
  useEffect(() => {
    const root = document.documentElement
    const chosen = getState().theme
    if (chosen === "system") delete root.dataset.theme
    else root.dataset.theme = chosen
  }, [theme])
  return null
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ThemeSync />
      {children}
    </ToastProvider>
  )
}
