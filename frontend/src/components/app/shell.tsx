"use client"

import { tr } from "@/lib/i18n"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { LuMoon, LuSun, LuUser } from "react-icons/lu"
import { SidebarIcon } from "@/components/home/icons"
import { LinkButton } from "@/components/ui/button"
import { useSession } from "@/lib/session"
import { update, useStore } from "@/lib/store"
import { useMedia } from "@/lib/use-media"
import { cn } from "@/lib/utils"
import Sidebar from "@/workspace/Sidebar"

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme } = useStore()
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  const dark = theme === "dark" || (theme === "system" && systemDark)

  return (
    <button
      type="button"
      onClick={() => update({ theme: dark ? "light" : "dark" })}
      aria-label={dark ? tr("Switch to light mode") : tr("Switch to dark mode")}
      title={dark ? tr("Light mode") : tr("Dark mode")}
      className={cn(
        "grid size-10 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink",
        className,
      )}
    >
      {dark ? <LuSun className="size-4.5" /> : <LuMoon className="size-4.5" />}
    </button>
  )
}

/** Frame around every workspace page. It stays mounted, so the sidebar keeps its state. */
export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const route = pathname.split("/")[1]
  const main = useRef<HTMLElement>(null)
  const isDesktop = useMedia("(min-width: 1024px)")
  const { sidebar } = useStore()
  const user = useSession()
  const [mobileOpen, setMobileOpen] = useState(false)

  const sidebarOpen = isDesktop ? sidebar : mobileOpen
  const setSidebarOpen = (v: boolean) => {
    if (isDesktop) update({ sidebar: v })
    else setMobileOpen(v)
  }

  useEffect(() => {
    setMobileOpen(false)
    main.current?.scrollTo({ top: 0, behavior: "instant" })
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  // Ctrl/Cmd + B toggles the unified workspace sidebar everywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault()
        if (isDesktop) update({ sidebar: !sidebar })
        else setMobileOpen((v) => !v)
      }
      if (e.key === "Escape" && !isDesktop) setMobileOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [isDesktop, sidebar])

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <Sidebar
        open={sidebarOpen}
        isDesktop={isDesktop}
        activeRoute={route}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-md sm:px-6">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="grid size-10 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink"
              aria-label={tr("Show sidebar")}
              title={isDesktop ? tr("Show sidebar (Ctrl+B)") : tr("Open menu")}
            >
              <SidebarIcon size={20} />
            </button>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <ThemeToggle />
            {user === null && (
              <LinkButton variant="ghost" className="h-10 min-h-10 px-3 text-sm" href="/sign-in">
                <LuUser className="size-4 sm:hidden" />
                <span className="sr-only sm:not-sr-only">{tr("Sign In")}</span>
              </LinkButton>
            )}
          </div>
        </header>

        <div className="flex min-h-0 min-w-0 flex-1">
          <main ref={main} id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto outline-none">
            <div key={pathname} className="animate-page-in">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
