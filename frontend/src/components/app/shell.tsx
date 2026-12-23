"use client"

import { tr } from "@/lib/i18n"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { LuMoon, LuSearch, LuSparkles, LuSun, LuUser, LuX } from "react-icons/lu"
import { SidebarIcon } from "@/components/home/icons"
import { Button, LinkButton } from "@/components/ui/button"
import { areaById, areas as engineAreas, localName, placeOf, priceOf } from "@/data/engine"
import { useGo } from "@/lib/routes"
import { setSignedIn } from "@/lib/session"
import { addRecent, allListings, placeName, selectPlace, update, useStore } from "@/lib/store"
import { useMedia } from "@/lib/use-media"
import { cn } from "@/lib/utils"
import Sidebar from "@/workspace/Sidebar"
import { areas as mapAreas, type Area as MapArea } from "@/workspace/data"
import { AssistantChat } from "./assistant"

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

function Search() {
  const state = useStore()
  const go = useGo()
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const q = text.trim().toLowerCase()
  const results = !q
    ? []
    : [
        ...engineAreas
          .filter((a) => a.name.toLowerCase().includes(q) || a.khmer.includes(text.trim()))
          .map((a) => ({
            id: a.id,
            label: placeName(a, state.language),
            detail: tr("Area"),
            pick: () => {
              selectPlace(placeOf(a))
              go("/explore")
            },
          })),
        ...allListings(state)
          .filter((l) => l.status !== "Draft" && [l.title, tr(l.title), l.type, tr(l.type)].join(" ").toLowerCase().includes(q))
          .slice(0, 5)
          .map((l) => ({
            id: l.id,
            label: tr(l.title),
            detail: `${localName(areaById(l.areaId)!)} · ${priceOf(l).price}`,
            pick: () => {
              addRecent({ id: l.id, label: l.title, route: `/marketplace/${l.id}` })
              go(`/marketplace/${l.id}`)
            },
          })),
      ].slice(0, 8)

  const pick = (i: number) => {
    results[i]?.pick()
    if (results[i]) {
      setText("")
      setOpen(false)
    }
  }

  return (
    <div
      className="relative min-w-0 max-w-md flex-1"
      onBlur={(e: { currentTarget: Element; relatedTarget: EventTarget | null }) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false)
      }}
    >
      <LuSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        type="search"
        role="combobox"
        aria-label={tr("Search areas and properties")}
        aria-expanded={open && !!q}
        aria-controls="search-results"
        aria-activedescendant={open && results[index] ? `result-${index}` : undefined}
        placeholder={tr("Search areas and properties...")}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e: { target: { value: string } }) => {
          setText(e.target.value)
          setOpen(true)
          setIndex(0)
        }}
        onKeyDown={(e: { key: string; preventDefault: () => void }) => {
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setIndex((i) => Math.min(results.length - 1, i + 1))
          }
          if (e.key === "ArrowUp") {
            e.preventDefault()
            setIndex((i) => Math.max(0, i - 1))
          }
          if (e.key === "Enter") pick(index)
          if (e.key === "Escape") setOpen(false)
        }}
        className="h-10 w-full rounded-lg border border-line bg-panel/50 pl-10 pr-3 text-sm text-ink transition-colors placeholder:text-muted hover:border-link/60 focus:border-link focus:bg-bg focus:outline-none"
      />
      {open && q && (
        <ul
          id="search-results"
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-lg border border-line bg-bg py-1 shadow-[0_16px_32px_-16px_rgb(0_0_0/0.4)]"
        >
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`result-${i}`}
              role="option"
              aria-selected={i === index}
              onMouseDown={(e: { preventDefault: () => void }) => e.preventDefault()}
              onClick={() => pick(i)}
              onMouseEnter={() => setIndex(i)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center justify-between gap-4 px-3.5 text-sm",
                i === index && "bg-panel",
              )}
            >
              <span className="font-medium text-ink">{r.label}</span>
              <span className="text-right text-xs text-muted">{r.detail}</span>
            </li>
          ))}
          {!results.length && (
            <li className="px-3.5 py-3 text-sm text-muted">{tr("No area or property matches “{0}”. Try BKK1 or shophouse.", text)}</li>
          )}
        </ul>
      )}
    </div>
  )
}

/** Frame around every workspace page. It stays mounted, so the sidebar and AI panel keep their state. */
export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const route = pathname.split("/")[1]
  const go = useGo()
  const main = useRef<HTMLElement>(null)
  const isDesktop = useMedia("(min-width: 1024px)")
  const { sidebar, user, recent } = useStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [chat, setChat] = useState(false)

  const sidebarOpen = isDesktop ? sidebar : mobileOpen
  const setSidebarOpen = (v: boolean) => {
    if (isDesktop) update({ sidebar: v })
    else setMobileOpen(v)
  }

  useEffect(() => {
    setMobileOpen(false)
    if (route === "assistant") setChat(false)
    main.current?.scrollTo({ top: 0, behavior: "instant" })
    main.current?.focus({ preventScroll: true })
  }, [pathname, route])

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

  const recentMapAreas: MapArea[] = (() => {
    const fromStore = recent
      .map((r) => mapAreas.find((a) => a.id === r.placeId || a.engineId === r.placeId))
      .filter((a): a is MapArea => Boolean(a))
    const unique = Array.from(new Map(fromStore.map((a) => [a.id, a])).values())
    return unique.length ? unique.slice(0, 4) : [mapAreas[0], mapAreas[3]]
  })()

  const handlePickArea = (a: MapArea) => {
    const eng = areaById(a.engineId)
    if (eng) selectPlace(placeOf(eng))
    setMobileOpen(false)
    go("/explore")
  }

  const handleSignOut = () => {
    setSignedIn(false)
    go("/")
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <Sidebar
        open={sidebarOpen}
        isDesktop={isDesktop}
        activeRoute={route}
        onClose={() => setSidebarOpen(false)}
        recent={recentMapAreas}
        onPickArea={handlePickArea}
        onSignOut={handleSignOut}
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

          <Search />

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <ThemeToggle />
            {route !== "assistant" && (
              <Button
                variant={chat ? "outline" : "ghost"}
                className="h-10 min-h-10 px-3 text-sm"
                aria-pressed={chat}
                onClick={() => setChat(!chat)}
              >
                <LuSparkles className="size-4 text-link" />
                <span className="sr-only sm:not-sr-only">{tr("Ask AI")}</span>
              </Button>
            )}
            {!user && (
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

          {chat && (
            <aside
              aria-label={tr("AI assistant")}
              className="no-print fixed inset-0 z-40 flex flex-col bg-bg md:left-auto md:w-[380px] md:border-l md:border-line xl:static xl:z-0 xl:h-full xl:shrink-0"
            >
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-line pl-4 pr-2">
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <LuSparkles className="size-4 text-link" />
                  {tr("AI Assistant")}
                </h2>
                <div className="flex items-center">
                  <LinkButton variant="ghost" className="h-9 min-h-9 px-3 text-xs" href="/assistant">
                    {tr("Full page")}
                  </LinkButton>
                  <Button variant="icon" aria-label={tr("Close assistant")} onClick={() => setChat(false)}>
                    <LuX className="size-4.5" />
                  </Button>
                </div>
              </div>
              <AssistantChat className="flex-1" />
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
