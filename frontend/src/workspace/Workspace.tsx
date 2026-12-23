import { tr } from "@/lib/i18n"
import type L from "leaflet"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { LuMoon, LuSun } from "react-icons/lu"
import {
  CloseIcon,
  LayersIcon,
  LocateIcon,
  MinusIcon,
  PlusIcon,
  PolygonIcon,
  SearchIcon,
  SidebarIcon,
} from "@/components/home/icons"
import { areaById, placeOf } from "@/data/engine"
import { useGo } from "@/lib/routes"
import { useMedia } from "@/lib/use-media"
import { selectPlace, update, useStore } from "@/lib/store"
import LocationPanel, { type PanelData } from "./LocationPanel"
import Sidebar from "./Sidebar"
import {
  PHNOM_PENH,
  areas,
  distanceM,
  inPolygon,
  nearestArea,
  poisAround,
  type Area,
  type LatLng,
  type LayerKey,
  type Radius,
} from "./data"

/* Leaflet needs a browser, so the map is never rendered on the server. */
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel" role="status" aria-label={tr("Loading map")} />,
})

type Selection = {
  center: LatLng
  area: Area
  label: string
  polygon: LatLng[] | null
  /** The point is outside every known area, so its score is a little lower. */
  near?: boolean
}

const layerMeta: { key: LayerKey; label: string; swatch: string }[] = [
  { key: "competitors", label: "Competitors", swatch: "rounded-full bg-acc" },
  { key: "facilities", label: "Facilities", swatch: "rounded-sm bg-sky" },
  { key: "properties", label: "Properties", swatch: "rounded-sm bg-ink" },
]

const chip = "rounded-lg border border-line bg-bg shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)]"

export default function Workspace({ onSignOut }: { onSignOut: () => void }) {
  const go = useGo()
  const isDesktop = useMedia("(min-width: 1024px)")
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  const { theme, category, place, sidebar } = useStore()
  const dark = theme === "dark" || (theme === "system" && systemDark)

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const sidebarOpen = isDesktop ? sidebar : mobileSidebarOpen
  const setSidebarOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      if (isDesktop) {
        const val = typeof next === "function" ? next(sidebar) : next
        update({ sidebar: val })
      } else {
        setMobileSidebarOpen(next)
      }
    },
    [isDesktop, sidebar],
  )
  const [map, setMap] = useState<L.Map | null>(null)
  const [radius, setRadius] = useState<Radius>(() => {
    const r = place && !place.polygon ? place.radius : 1000
    return r === 500 || r === 2000 ? r : 1000
  })
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({ competitors: true, facilities: true, properties: true })
  const [layersOpen, setLayersOpen] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(() => {
    if (!place) return null
    const matched = areas.find((a) => a.id === place.id || a.engineId === place.id)
    return matched ? { center: matched.center, area: matched, label: matched.name, polygon: null } : null
  })
  const [panelCollapsed, setPanelCollapsed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [draft, setDraft] = useState<LatLng[]>([])
  const [recent, setRecent] = useState<Area[]>([areas[0], areas[3]])

  // Search
  const [query, setQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return areas.slice(0, 5)
    return areas.filter((a) => [a.name, tr(a.name), a.district, tr(a.district), a.id].join(" ").toLowerCase().includes(q))
  }, [query])

  useEffect(() => {
    if (!isDesktop) setMobileSidebarOpen(false)
  }, [isDesktop])

  // Ctrl/Cmd + B toggles the sidebar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault()
        setSidebarOpen((v) => !v)
      }
      if (e.key === "Escape") {
        if (drawing) {
          setDrawing(false)
          setDraft([])
        } else if (!isDesktop) setSidebarOpen(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [drawing, isDesktop, setSidebarOpen])

  // Short simulated load whenever the selection or radius changes.
  useEffect(() => {
    if (!selection) return
    setLoading(true)
    const t = setTimeout(() => setLoading(false), 550)
    return () => clearTimeout(t)
  }, [selection, radius])

  const syncStorePlace = useCallback((area: Area, r: Radius) => {
    const eng = areaById(area.engineId)
    if (eng) selectPlace(placeOf(eng, r))
  }, [])

  const select = useCallback(
    (s: Selection, r: Radius = radius) => {
      setSelection(s)
      setPanelCollapsed(false)
      setRecent((prev) => [s.area, ...prev.filter((a) => a.id !== s.area.id)].slice(0, 4))
      syncStorePlace(s.area, r)
    },
    [radius, syncStorePlace],
  )

  const pickArea = useCallback(
    (a: Area) => {
      select({ center: a.center, area: a, label: a.name, polygon: null })
      setQuery("")
      setSearchFocused(false)
      inputRef.current?.blur()
      if (!isDesktop) setSidebarOpen(false)
    },
    [select, isDesktop],
  )

  const onMapClick = useCallback(
    (p: LatLng) => {
      if (drawing) {
        setDraft((d) => [...d, p])
        return
      }
      const near = nearestArea(p)
      const close = distanceM(p, near.center) < 900
      select({ center: p, area: near, label: close ? near.name : tr("Near {0}", near.name), polygon: null, near: !close })
    },
    [drawing, select],
  )

  const finishPolygon = () => {
    if (draft.length < 3) return
    const c: LatLng = [draft.reduce((s, p) => s + p[0], 0) / draft.length, draft.reduce((s, p) => s + p[1], 0) / draft.length]
    const near = nearestArea(c)
    select({ center: c, area: near, label: tr("Custom area near {0}", near.name), polygon: draft })
    setDrawing(false)
    setDraft([])
  }

  const handleAnalyze = () => {
    if (!selection) return
    const eng = areaById(selection.area.engineId)
    if (eng) {
      const nextPlace = placeOf(eng, radius)
      selectPlace(nextPlace)
      update({ analyzed: { place: nextPlace, category } })
    }
    go("/analysis")
  }

  const pois = useMemo(() => poisAround(selection?.area.center ?? PHNOM_PENH), [selection?.area.center])

  const withDist = useMemo(() => {
    if (!selection) return []
    return pois
      .map((p) => ({ ...p, dist: distanceM(selection.center, p.pos) }))
      .filter((p) => (selection.polygon ? inPolygon(p.pos, selection.polygon) : p.dist <= radius))
      .sort((a, b) => a.dist - b.dist)
  }, [pois, selection, radius])

  const inRange = useMemo(() => new Set(withDist.map((p) => p.id)), [withDist])

  const panelData: PanelData | null = selection
    ? {
        name: tr(selection.label),
        district: selection.area.district,
        score: Math.max(
          40,
          Math.min(
            98,
            selection.area.score + (radius === 500 ? -3 : radius === 2000 ? 2 : 0) - (selection.near ? 4 : 0),
          ),
        ),
        reasons: selection.area.reasons,
        scopeLabel: selection.polygon ? tr("Drawn area") : radius === 500 ? tr("{0} m radius", 500) : tr("{0} km radius", radius / 1000),
        competitors: withDist.filter((p) => p.kind === "competitors"),
        facilities: withDist.filter((p) => p.kind === "facilities"),
        properties: withDist.filter((p) => p.kind === "properties"),
      }
    : null

  const showSuggestions = searchFocused

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <Sidebar
        open={sidebarOpen}
        isDesktop={isDesktop}
        activeRoute="explore"
        onClose={() => setSidebarOpen(false)}
        recent={recent}
        onPickArea={pickArea}
        onSignOut={onSignOut}
      />

      <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 outline-none" aria-label={tr("Explore map")}>
        <MapView
          dark={dark}
          center={selection?.center ?? null}
          radius={radius}
          polygon={selection?.polygon ?? null}
          draft={draft}
          drawing={drawing}
          pois={pois}
          inRange={inRange}
          layers={layers}
          activeId={hovered}
          onMapClick={onMapClick}
          onPoiHover={setHovered}
          onReady={setMap}
        />

        {/* Top bar: sidebar toggle, search, radius, polygon tool */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start gap-2 p-4">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={`pointer-events-auto grid size-12 place-items-center text-ink transition-colors hover:bg-panel ${chip}`}
              aria-label={tr("Show sidebar")}
              title={tr("Show sidebar (Ctrl+B)")}
            >
              <SidebarIcon size={20} />
            </button>
          )}

          <div className="pointer-events-auto relative min-w-0 flex-1 sm:max-w-md">
            <div className={`flex h-12 items-center gap-2 px-4 ${chip} ${showSuggestions ? "rounded-b-none" : ""}`}>
              <SearchIcon size={18} className="shrink-0 text-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setCursor(0)
                }}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 120)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault()
                    setCursor((c) => Math.min(c + 1, results.length - 1))
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault()
                    setCursor((c) => Math.max(c - 1, 0))
                  } else if (e.key === "Enter" && results[cursor]) {
                    pickArea(results[cursor])
                  } else if (e.key === "Escape") {
                    inputRef.current?.blur()
                  }
                }}
                placeholder={tr("Search an area in Phnom Penh")}
                aria-label={tr("Search location")}
                role="combobox"
                aria-expanded={showSuggestions}
                aria-controls="search-results"
                aria-activedescendant={showSuggestions && results[cursor] ? `opt-${results[cursor].id}` : undefined}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label={tr("Clear search")} className="grid size-8 place-items-center rounded-lg text-muted hover:text-ink">
                  <CloseIcon size={16} />
                </button>
              )}
            </div>
            {showSuggestions && (
              <ul
                id="search-results"
                role="listbox"
                className="absolute inset-x-0 top-full max-h-80 overflow-y-auto rounded-b-lg border border-t-0 border-line bg-bg py-2 shadow-[0_16px_32px_-16px_rgb(0_0_0/0.4)]"
              >
                {!query && <li className="px-4 pb-1 pt-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{tr("Popular areas")}</li>}
                {results.length === 0 ? (
                  <li className="px-4 py-3 text-sm text-muted">{tr("No area matches \"{0}\". Try BKK1, Toul Kork or Riverside.", query)}</li>
                ) : (
                  results.map((a, i) => (
                    <li
                      key={a.id}
                      id={`opt-${a.id}`}
                      role="option"
                      aria-selected={i === cursor}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickArea(a)}
                      onMouseEnter={() => setCursor(i)}
                      className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 ${i === cursor ? "bg-panel" : ""}`}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-panel font-heading text-xs font-bold text-ink">
                        {a.score}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{tr(a.name)}</span>
                        <span className="block truncate text-xs text-muted">{tr("{0}, Phnom Penh", a.district)}</span>
                      </span>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          <div className="pointer-events-auto flex w-full gap-2 sm:w-auto">
            <div role="radiogroup" aria-label={tr("Radius")} className={`flex h-12 items-center gap-1 p-1 ${chip}`}>
              {([500, 1000, 2000] as Radius[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={radius === r && !selection?.polygon}
                  onClick={() => {
                    setRadius(r)
                    if (selection) {
                      syncStorePlace(selection.area, r)
                      if (selection.polygon) setSelection({ ...selection, polygon: null, label: selection.area.name })
                    }
                  }}
                  className={`h-full rounded-md px-3 text-sm font-semibold transition-colors ${
                    radius === r && !selection?.polygon ? "bg-blue text-sky [color-scheme:dark]" : "text-muted hover:text-ink"
                  }`}
                >
                  {r === 500 ? "500m" : r === 1000 ? "1km" : "2km"}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setDrawing((v) => !v)
                setDraft([])
              }}
              aria-pressed={drawing}
              className={`flex h-12 items-center gap-2 px-4 text-sm font-semibold transition-colors ${chip} ${
                drawing ? "!bg-blue text-sky [color-scheme:dark]" : "text-ink hover:bg-panel"
              }`}
            >
              <PolygonIcon size={18} />
              <span className="hidden sm:inline">{tr("Draw area")}</span>
            </button>
            <button
              type="button"
              onClick={() => update({ theme: dark ? "light" : "dark" })}
              aria-label={dark ? tr("Switch to light mode") : tr("Switch to dark mode")}
              title={dark ? tr("Light mode") : tr("Dark mode")}
              className={`ml-auto grid size-12 shrink-0 place-items-center text-ink transition-colors hover:bg-panel sm:ml-0 ${chip}`}
            >
              {dark ? <LuSun className="size-4.5" /> : <LuMoon className="size-4.5" />}
            </button>
          </div>
        </div>

        {/* Drawing helper */}
        {drawing && (
          <div
            role="status"
            className={`absolute left-1/2 top-36 z-20 flex -translate-x-1/2 items-center gap-3 py-2 pl-4 pr-2 text-sm sm:top-20 ${chip}`}
          >
            <span className="text-muted">
              {draft.length < 3 ? tr("Click the map to add points ({0}/3 minimum)", draft.length) : tr("{0} points", draft.length)}
            </span>
            <button
              type="button"
              onClick={finishPolygon}
              disabled={draft.length < 3}
              className="rounded-md bg-acc px-3 py-1.5 font-semibold text-deep disabled:opacity-50"
            >
              {tr("Finish")}
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawing(false)
                setDraft([])
              }}
              className="rounded-md px-3 py-1.5 font-semibold text-muted hover:text-ink"
            >
              {tr("Cancel")}
            </button>
          </div>
        )}

        {/* Layers + legend */}
        <div className={`absolute left-4 z-20 ${selection && !isDesktop ? "bottom-[276px]" : "bottom-8"}`}>
          {layersOpen || isDesktop ? (
            <div className={`w-56 p-4 ${chip}`}>
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-sm font-bold text-ink">
                  <LayersIcon size={16} />{" "}{tr("Layers")}
                </p>
                {!isDesktop && (
                  <button type="button" onClick={() => setLayersOpen(false)} aria-label={tr("Close layers")} className="grid size-7 place-items-center rounded-md text-muted">
                    <CloseIcon size={16} />
                  </button>
                )}
              </div>
              <ul className="mt-3 space-y-1">
                {layerMeta.map((l) => (
                  <li key={l.key}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-md px-1 py-1.5 text-sm text-ink">
                      <span className={`size-3 ${l.swatch}`} aria-hidden="true" />
                      <span className="flex-1">{tr(l.label)}</span>
                      <input
                        type="checkbox"
                        checked={layers[l.key]}
                        onChange={(e) => setLayers((s) => ({ ...s, [l.key]: e.target.checked }))}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className="relative h-5 w-9 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-bg after:shadow after:transition-transform peer-checked:bg-acc peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-current"
                      />
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-line pt-3 text-[11px] text-muted">{tr("Sample data · Click the map to select a spot")}</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLayersOpen(true)}
              className={`flex h-11 items-center gap-2 px-4 text-sm font-semibold text-ink ${chip}`}
            >
              <LayersIcon size={18} />{" "}{tr("Layers")}
            </button>
          )}
        </div>

        {/* Zoom + locate */}
        <div
          className={`absolute z-20 flex flex-col gap-2 transition-[right] duration-300 ${
            selection && isDesktop && !panelCollapsed ? "right-[412px]" : "right-4"
          } ${selection && !isDesktop ? "bottom-[276px]" : "bottom-8"}`}
        >
          <button
            type="button"
            onClick={() => map?.flyTo(selection?.center ?? PHNOM_PENH, 14, { duration: 0.6 })}
            className={`grid size-11 place-items-center text-ink hover:bg-panel ${chip}`}
            aria-label={tr("Recenter map")}
            title={tr("Recenter")}
          >
            <LocateIcon size={18} />
          </button>
          <div className={`flex flex-col overflow-hidden ${chip}`}>
            <button type="button" onClick={() => map?.zoomIn()} className="grid size-11 place-items-center text-ink hover:bg-panel" aria-label={tr("Zoom in")}>
              <PlusIcon size={18} />
            </button>
            <span className="h-px bg-line" aria-hidden="true" />
            <button type="button" onClick={() => map?.zoomOut()} className="grid size-11 place-items-center text-ink hover:bg-panel" aria-label={tr("Zoom out")}>
              <MinusIcon size={18} />
            </button>
          </div>
        </div>

        {/* Empty-state hint */}
        {!selection && !drawing && (
          <div className={`absolute bottom-8 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 px-4 py-2.5 text-sm text-muted md:flex ${chip}`}>
            {tr("Search an area or click anywhere on the map to see its score")}
          </div>
        )}

        {selection && panelData && (
          <LocationPanel
            data={panelData}
            loading={loading}
            radius={radius}
            isDesktop={isDesktop}
            collapsed={panelCollapsed}
            onCollapse={setPanelCollapsed}
            onClose={() => setSelection(null)}
            onHover={setHovered}
            onAnalyze={handleAnalyze}
          />
        )}
      </main>
    </div>
  )
}
