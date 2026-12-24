"use client"

import { tr } from "@/lib/i18n"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { LuSearch, LuUser } from "react-icons/lu"
import { SidebarIcon } from "@/components/home/icons"
import { PreferencesMenu } from "@/components/ui/preferences-menu"
import { Button, LinkButton } from "@/components/ui/button"
import { getListings, useData } from "@/lib/api"
import { listingPrice, listingTitle, propertyName, sangkatName } from "@/lib/labels"
import { useGo } from "@/lib/routes"
import { useSession } from "@/lib/session"
import { addRecent, selectPlace, update, useStore } from "@/lib/store"
import { openThida } from "@/lib/thida-chat"
import { useMedia } from "@/lib/use-media"
import { cn } from "@/lib/utils"
import Sidebar from "@/workspace/Sidebar"
import { areaName, findAreas, placeAt, recentAreas, useCity, type Area, type City } from "@/workspace/data"
import { ThidaPicture } from "./thida-picture"

function Search({ city, onPickArea }: { city: City; onPickArea: (a: Area) => void }) {
  const { language } = useStore()
  const listings = useData("listings", () => getListings())
  const go = useGo()
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const q = text.trim().toLowerCase()
  const results = !q
    ? []
    : [
        ...findAreas(city.areas, text).slice(0, 5).map((a) => ({
          id: a.id,
          label: areaName(a, language),
          detail: tr(a.khan),
          pick: () => onPickArea(a),
        })),
        ...(listings.data ?? [])
          .filter((l) => [listingTitle(l), propertyName(l.property_type), l.property_type].join(" ").toLowerCase().includes(q))
          .slice(0, 5)
          .map((l) => ({
            id: l.id,
            label: listingTitle(l),
            detail: `${sangkatName(city.sangkatOf.get(l.sangkat_id), language)} · ${listingPrice(l)}`,
            pick: () => {
              addRecent({ id: l.id, label: listingTitle(l), route: `/marketplace/${l.id}` })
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
            <li className="px-3.5 py-3 text-sm text-muted">{tr("No area or property matches “{0}”. Try BKK1 or shop house.", text)}</li>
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
  const { sidebar, recent, category } = useStore()
  const user = useSession()
  const city = useCity(category)
  const [mobileOpen, setMobileOpen] = useState(false)

  const sidebarOpen = isDesktop ? sidebar : mobileOpen
  const setSidebarOpen = (v: boolean) => {
    if (isDesktop) update({ sidebar: v })
    else setMobileOpen(v)
  }

  useEffect(() => {
    setMobileOpen(false)
    main.current?.scrollTo({ top: 0, behavior: "instant" })
    /* Keep focus on the language button after a language change, which draws this page again. */
    if (!document.activeElement?.closest("[data-preferences]")) main.current?.focus({ preventScroll: true })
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

  const pickArea = (a: Area) => {
    selectPlace(placeAt(a.hex, city.sangkatOf.get(a.hex.sangkat_id), 1000))
    setMobileOpen(false)
    go("/explore")
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <Sidebar
        open={sidebarOpen}
        isDesktop={isDesktop}
        activeRoute={route}
        onClose={() => setSidebarOpen(false)}
        recent={recentAreas(city, recent)}
        onPickArea={pickArea}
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

          <Search city={city} onPickArea={pickArea} />

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <PreferencesMenu />
            {route !== "assistant" && (
              <Button
                variant="ghost"
                className="h-10 min-h-10 px-3 text-sm"
                onClick={() => openThida(true)}
              >
                <ThidaPicture className="size-6" />
                <span className="sr-only sm:not-sr-only">{tr("Ask Thida")}</span>
              </Button>
            )}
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
