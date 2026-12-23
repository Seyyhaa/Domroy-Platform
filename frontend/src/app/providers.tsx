"use client"

import { Fragment, useEffect, useLayoutEffect, type ReactNode } from "react"
import { ToastProvider } from "@/components/ui/toast"
import { setActiveLanguage } from "@/lib/i18n"
import { FloatingChat } from "@/components/app/chat-widget"
import { getState, useStore } from "@/lib/store"
import { startSync } from "@/lib/sync"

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

/** Sets the language before the pages inside are drawn, and draws them again when it changes. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const { language } = useStore()
  setActiveLanguage(language)
  useLayoutEffect(() => {
    document.documentElement.lang = language
    delete document.documentElement.dataset.wait
  }, [language])
  return <Fragment key={language}>{children}</Fragment>
}

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => { void startSync() }, [])
  return (
    <ToastProvider>
      <ThemeSync />
      <LanguageProvider>
        {children}
        <FloatingChat />
      </LanguageProvider>
    </ToastProvider>
  )
}
