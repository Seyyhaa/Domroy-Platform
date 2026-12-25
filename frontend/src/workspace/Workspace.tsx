import { tr } from "@/lib/i18n"
import type L from "leaflet"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PreferencesMenu } from "@/components/ui/preferences-menu"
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
import { LoadError } from "@/components/app/load-error"
import { useToast } from "@/components/ui/toast"
import facts from "@/data/facts.json"
import { getAnalysis, getBusiness, getExplanation, getListings, getOpenLayers, getOpenShapes, getPlaces, getTop5, useData, type HexProps, type MapPlace, type Radius, type Vertical } from "@/lib/api"
import { count, listingPrice, listingTitle, meters, nameOf, radiusName } from "@/lib/labels"
import { onShowOnMap } from "@/lib/map-link"
import { useGo } from "@/lib/routes"
import { useMedia } from "@/lib/use-media"
import { selectPlace, update, useStore } from "@/lib/store"
import type { OpenShown } from "./MapView"
import { AlertControl } from "./alert-control"
import LocationPanel, { type PanelData } from "./LocationPanel"
import Sidebar from "./Sidebar"
import { PHNOM_PENH, areaName, distanceM, facilityTypes, findAreas, hexAt, inPolygon, placeAt, recentAreas, scoreTitle, useCity, type Area, type LatLng, type LayerKey, type Poi } from "./data"
import { isGap, pinTypes, type LayerId } from "./layers"

/* Leaflet needs a browser, so the map is never rendered on the server. */
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel" role="status" aria-label={tr("Loading map")} />,
})

type Selection = { center: LatLng; hex: HexProps; polygon: LatLng[] | null }

const layerMeta: { key: LayerKey; label: string; swatch: string }[] = [
  { key: "competitors", label: "Competitors", swatch: "rounded-full bg-acc" },
  { key: "facilities", label: "Facilities", swatch: "rounded-sm bg-sky" },
  { key: "properties", label: "Properties", swatch: "rounded-sm bg-ink" },
]

const gapMeta: { id: Vertical; label: string }[] = [
  { id: "clinic", label: "Healthcare gap" },
  { id: "school", label: "Education gap" },
]
/** One shared empty list, so the map does not draw again without a change. */
const noOpen: OpenShown[] = []
/** More pins than this would hide the streets. The numbers in the panel always count every place. */
const MAX_PINS = 400
/** Stueng Mean chey, the example area on the homepage, opens on a first visit. */
const FIRST_HEX = "8865846adbfffff"
const facilityNames: Record<string, string> = { health_facility: "Health place", school: "School", kindergarten: "Kindergarten", university: "University", market: "Market", bank: "Bank" }
const areaRadius: Radius = 2000

const byDistance = (a: { dist: number }, b: { dist: number }) => a.dist - b.dist
const fromAddress = () => {
  const q = new URLSearchParams(window.location.search)
  return { layer: q.get("layer"), hex: q.get("hex") }
}

const chip = "rounded-lg border border-line bg-bg shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)]"

function Switch({ swatch, label, hint, on, onChange }: { swatch: string; label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <li title={hint}>
      <label className="flex cursor-pointer items-center gap-3 rounded-md px-1 py-1.5 text-sm text-ink">
        <span className={`size-3 ${swatch}`} aria-hidden="true" />
        <span className="flex-1">{label}</span>
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span
          aria-hidden="true"
          className="relative h-5 w-9 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-bg after:shadow after:transition-transform peer-checked:bg-acc peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-current"
        />
      </label>
    </li>
  )
}

export default function Workspace() {
  const go = useGo()
  const isDesktop = useMedia("(min-width: 1024px)")
  const toast = useToast()
  const { category, place, sidebar, language, recent } = useStore()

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
  const [radius, setRadius] = useState<Radius>(() => (place?.radius === 500 || place?.radius === 2000 ? place.radius : 1000))
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({ competitors: true, facilities: true, properties: true })
  const [layersOpen, setLayersOpen] = useState(false)
  /* The gap switches color the map and change the score. Without them the score is for the chosen business. */
  const [gap, setGap] = useState<Vertical | null>(() => { const { layer } = fromAddress(); return layer && isGap(layer) ? layer : null })
  const layer: LayerId = gap ?? category
  /* Layers from Open Development Cambodia, off until someone switches them on. They never change a score. */
  const openLayers = useData("open-layers", getOpenLayers)
  const [shownOpen, setShownOpen] = useState<string[]>([])
  const openShapes = useData(shownOpen.length ? shownOpen.join() : null, () => Promise.all(shownOpen.map(async (id) => ({ id, shapes: await getOpenShapes(id) }))))
  const openError = openShapes.error?.message
  useEffect(() => { if (openError) toast(tr(openError)) }, [openError, toast])
  const city = useCity(layer)
  /** undefined: nothing chosen yet, so the last place opens. null: closed by the visitor. */
  const [chosen, setChosen] = useState<Selection | null | undefined>(undefined)
  const [start] = useState(() => ({ hex: fromAddress().hex, place }))
  const selection = useMemo<Selection | null>(() => {
    if (chosen !== undefined) return chosen
    const hex = city.byId.get(start.hex ?? "") ?? (start.place && hexAt(city.hexes, [start.place.lat, start.place.lon])) ?? city.byId.get(FIRST_HEX)
    return hex ? { center: [hex.lat, hex.lon], hex, polygon: null } : null
  }, [chosen, city.byId, city.hexes, start])
  const [panelCollapsed, setPanelCollapsed] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [draft, setDraft] = useState<LatLng[]>([])

  // Search
  const [query, setQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const top5 = useData("top5", getTop5)
  const sites = useMemo(() => (gap && top5.data?.[gap]) || [], [gap, top5.data])
  /* With an empty search box: the Top 5 of an open gap map, or else the areas where most people live. */
  const results = useMemo((): Area[] => {
    if (query.trim()) return findAreas(city.areas, query).slice(0, 20)
    if (!sites.length) return city.areas.slice(0, 5)
    return sites.flatMap((site) => {
      const hex = city.byId.get(site.hex_id)
      const s = hex && city.sangkatOf.get(hex.sangkat_id)
      return s ? [{ id: site.hex_id, name: s.name, khmer: s.name_km, khan: s.khan, hex, score: city.scores.get(site.hex_id) ?? null }] : []
    })
  }, [query, city.areas, city.byId, city.sangkatOf, city.scores, sites])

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

  // The address always names the open area, so a copied link shows the same thing.
  const hexId = selection?.hex.hex_id
  useEffect(() => {
    if (!city.hexes.length) return
    window.history.replaceState(null, "", `/explore?${new URLSearchParams({ layer, ...(hexId && { hex: hexId }) })}`)
  }, [layer, hexId, city.hexes.length])

  const rememberPlace = useCallback((hex: HexProps, r: Radius) => selectPlace(placeAt(hex, city.sangkatOf.get(hex.sangkat_id), r)), [city.sangkatOf])

  const select = useCallback(
    (s: Selection) => {
      setChosen(s)
      setPanelCollapsed(false)
      rememberPlace(s.hex, radius)
    },
    [radius, rememberPlace],
  )

  const showLayer = useCallback((id: string) => {
    setGap(isGap(id) ? id : null)
    if (!isGap(id)) update({ category: id })
  }, [])

  // A link such as /explore?layer=pharmacy chooses the business.
  useEffect(() => {
    const { layer: wanted } = fromAddress()
    if (wanted && !isGap(wanted)) update({ category: wanted })
  }, [])
  // An unknown type in a link falls back to coffee shops once the list is here.
  useEffect(() => {
    if (city.types && !city.types.place_types.some((t) => t.id === category)) update({ category: "coffee_shop" })
  }, [city.types, category])

  // Thida can move the map while it is open.
  const { byId } = city
  useEffect(() => onShowOnMap((spot) => {
    showLayer(spot.layer)
    const hex = byId.get(spot.hex ?? "")
    if (hex) select({ center: [hex.lat, hex.lon], hex, polygon: null })
  }), [byId, select, showLayer])

  const pickArea = useCallback(
    (a: Area) => {
      select({ center: [a.hex.lat, a.hex.lon], hex: a.hex, polygon: null })
      setQuery("")
      setSearchFocused(false)
      inputRef.current?.blur()
      if (!isDesktop) setSidebarOpen(false)
    },
    [select, isDesktop, setSidebarOpen],
  )

  const onMapClick = useCallback(
    (p: LatLng) => {
      if (drawing) {
        setDraft((d) => [...d, p])
        return
      }
      const hex = hexAt(city.hexes, p)
      if (hex) select({ center: p, hex, polygon: null })
      else if (city.hexes.length) toast(tr("There is no data here. Choose a place in Phnom Penh."))
    },
    [drawing, select, city.hexes, toast],
  )

  const finishPolygon = () => {
    if (draft.length < 3) return
    const c: LatLng = [draft.reduce((s, p) => s + p[0], 0) / draft.length, draft.reduce((s, p) => s + p[1], 0) / draft.length]
    const hex = hexAt(city.hexes, c)
    if (!hex) return toast(tr("There is no data here. Choose a place in Phnom Penh."))
    if (draft.some((p) => distanceM(c, p) > areaRadius)) return toast(tr("This area is too big. Keep every point within 2 km of its center."))
    select({ center: c, hex, polygon: draft })
    setDrawing(false)
    setDraft([])
  }

  const switchGap = (id: Vertical, on: boolean) => {
    setGap(on ? id : null)
    if (on) map?.flyTo(PHNOM_PENH, 12, { duration: 0.6 })
  }

  const handleAnalyze = () => {
    if (!selection) return
    const next = placeAt(selection.hex, city.sangkatOf.get(selection.hex.sangkat_id), radius)
    selectPlace(next)
    update({ analyzed: { place: next, category } })
    go("/analysis")
  }

  /* ---------- Real places and numbers around the chosen point ---------- */
  const { type } = city
  const vertical = gap
  const center = selection?.center
  const reach = selection?.polygon ? areaRadius : radius
  const spot = center && `${center[0].toFixed(5)},${center[1].toFixed(5)}`
  const at = { lat: center?.[0] ?? 0, lon: center?.[1] ?? 0 }
  const rivalTypes = pinTypes(layer)
  const rivals = useData(spot ? `${rivalTypes}|${spot}|${reach}` : null, () => getPlaces(rivalTypes, at, reach))
  const otherTypes = facilityTypes.filter((t) => !rivalTypes.includes(t))
  const others = useData(spot ? `${otherTypes}|${spot}|${reach}` : null, () => getPlaces(otherTypes, at, reach))
  const listings = useData("listings", () => getListings())
  const business = useData(selection && !vertical ? `${hexId}|${layer}|${radius}` : null, () => getBusiness(hexId ?? "", layer, radius))
  const gapDetail = useData(selection && vertical ? `${hexId}|${radius}` : null, () => getAnalysis(selection!.hex, radius))
  const site = sites.find((x) => x.hex_id === hexId)
  const explained = useData(vertical && selection && top5.data && !site ? `${hexId}|${vertical}` : null, () => getExplanation(hexId ?? "", vertical!))

  const pois = useMemo((): Poi[] => {
    const place = (kind: LayerKey, detail: (p: MapPlace) => string) => (p: MapPlace): Poi =>
      ({ id: `${kind}-${p.id}`, kind, name: (language === "en" && p.name_en) || p.name || tr("No published name"), detail: detail(p), source: p.sources[0] ?? "", pos: [p.lat, p.lon] })
    return [
      ...(rivals.data?.places.map(place("competitors", (p) => (type ? nameOf(type, language) : tr(facilityNames[p.type] ?? "")))) ?? []),
      ...(others.data?.places.map(place("facilities", (p) => tr(facilityNames[p.type] ?? ""))) ?? []),
      ...(listings.data?.map((l): Poi => ({ id: l.id, kind: "properties", name: listingTitle(l), detail: `${count(l.size_m2)} m²`, source: l.is_demo ? tr("Demo data") : tr("Posted by a user"), pos: [l.lat, l.lon], price: l.transaction_type === "rent" ? tr("{0}/mo", `$${count(l.price_usd)}`) : listingPrice(l) })) ?? []),
    ]
  }, [rivals.data, others.data, listings.data, type, language])

  const withDist = useMemo(() => {
    if (!selection) return []
    return pois
      .map((p) => ({ ...p, dist: distanceM(selection.center, p.pos) }))
      .filter((p) => (selection.polygon ? inPolygon(p.pos, selection.polygon) : p.dist <= radius))
      .sort(byDistance)
  }, [pois, selection, radius])
  const found = (kind: LayerKey) => { const rows = withDist.filter((p) => p.kind === kind); return { total: rows.length, rows } }

  /* The closest places of each kind, and every listing in the city. */
  const pins = useMemo(() => [
    ...withDist.filter((p) => p.kind === "competitors").slice(0, MAX_PINS),
    ...withDist.filter((p) => p.kind === "facilities").slice(0, MAX_PINS),
    ...pois.filter((p) => p.kind === "properties"),
  ], [withDist, pois])
  const inRange = useMemo(() => new Set(withDist.map((p) => p.id)), [withDist])

  const numbers = vertical ? gapDetail.data?.[vertical] : undefined
  const score = vertical
    ? numbers?.gap_score ?? (selection ? city.scores.get(selection.hex.hex_id) ?? null : null)
    : business.data?.room_score ?? null
  const failed = [business, gapDetail, rivals, others].find((d) => d.error)

  const verdict = () => {
    if (score === null) return tr("No score")
    const steps = vertical ? ["Small gap", "Some gap", "Large gap", "Very large gap"] : ["Little room to compete", "Some room to compete", "Good room to compete", "A lot of room to compete"]
    const ends = vertical ? [10, 25, 50] : [25, 50, 75]
    return tr(steps[ends.filter((end) => score > end).length])
  }
  const reasons = (): string[] => {
    if (vertical) {
      if (site) return language === "km" ? site.explanation_km : site.explanation_en
      return explained.data?.text ?? []
    }
    const b = business.data
    if (!b) return []
    return [
      ...(type && !type.has_score ? [tr(type.note ?? "This type has no score, so the map has no colors.")] : []),
      tr("{0} people live within {1}", count(b.people_within), radiusName(radius)),
      ...(type?.has_score && b.residents_per_shop !== null ? [tr("{0} residents per shop, counting yours", count(b.residents_per_shop))] : []),
      ...(type?.has_score && b.room_score === null ? [tr("Fewer than 1,000 people live this close, so there is no score.")] : []),
      ...(b.nearest[0] ? [tr("The closest one is {0} away", meters(b.nearest[0].distance_m))] : []),
    ]
  }

  const sangkat = selection && city.sangkatOf.get(selection.hex.sangkat_id)
  const sangkatLabel = sangkat ? areaName({ name: sangkat.name, khmer: sangkat.name_km }, language) : tr("Phnom Penh")
  const panelData: PanelData | null = selection
    ? {
        name: selection.polygon ? tr("Custom area near {0}", sangkatLabel) : sangkatLabel,
        district: tr(sangkat?.khan ?? ""),
        score,
        /* The top step, "A lot of room to compete". A large gap in clinics or schools is a need, so it stays coral. */
        high: !vertical && score !== null && score > 75,
        verdict: verdict(),
        scoreTitle: scoreTitle(layer, type, language),
        reasonsTitle: site ? tr("Why this is number {0}", site.rank) : tr("Why this score"),
        reasons: reasons(),
        note: selection.polygon ? tr("The score is for {0} around the center. The lists below count only your drawn area.", radiusName(radius))
          : site && language === "km" && !top5.data?.meta.khmer_approved_by ? tr("Draft translation")
          : vertical ? undefined : tr("Compared with the rest of the city. It is not a chance of success."),
        scopeLabel: selection.polygon ? tr("Drawn area") : radius === 500 ? tr("{0} m radius", 500) : tr("{0} km radius", radius / 1000),
        competitorsTitle: vertical === "clinic" ? tr("Health places") : vertical === "school" ? tr("Schools") : tr("Competitors"),
        competitors: found("competitors"),
        facilities: found("facilities"),
        properties: found("properties"),
        alert: !vertical && !selection.polygon && <AlertControl key={`${hexId}-${layer}`} hex={selection.hex} sangkat={sangkat ?? undefined} type={layer} radius={radius} />,
      }
    : null
  const loading = rivals.loading || others.loading || business.loading || gapDetail.loading || explained.loading

  const showSuggestions = searchFocused

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <Sidebar
        open={sidebarOpen}
        isDesktop={isDesktop}
        activeRoute="explore"
        onClose={() => setSidebarOpen(false)}
        recent={recentAreas(city, recent)}
        onPickArea={pickArea}
      />

      <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 outline-none" aria-label={tr("Explore map")}>
        <MapView
          gap={gap && city.hexMap ? { layer: gap, hexes: city.hexMap, scores: city.scores, sites } : null}
          center={selection?.center ?? null}
          radius={radius}
          polygon={selection?.polygon ?? null}
          draft={draft}
          drawing={drawing}
          pois={pins}
          inRange={inRange}
          layers={layers}
          open={openShapes.data ?? noOpen}
          activeId={hovered}
          onMapClick={onMapClick}
          onPoiHover={setHovered}
          onPoiOpen={(p) => { if (p.kind === "properties" && !drawing) go(`/marketplace/${p.id}`) }}
          onReady={setMap}
        />

        {/* Top bar: sidebar toggle, search, radius, polygon tool */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[25] flex flex-wrap items-start gap-2 p-4">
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
                {!query && <li className="px-4 pb-1 pt-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{sites.length ? (gap === "clinic" ? tr("Top 5 places for a new clinic") : tr("Top 5 places for a new school")) : tr("Areas with the most people")}</li>}
                {results.length === 0 ? (
                  <li className="px-4 py-3 text-sm text-muted">{tr("No area matches \"{0}\". Try BKK1, Toul Kork or Olympic.", query)}</li>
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
                        {a.score ?? "–"}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{areaName(a, language)}</span>
                        <span className="block truncate text-xs text-muted">{tr("{0}, Phnom Penh", tr(a.khan))}</span>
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
                      rememberPlace(selection.hex, r)
                      if (selection.polygon) setChosen({ ...selection, polygon: null })
                    }
                  }}
                  className={`h-full rounded-md px-2.5 text-sm sm:px-3 font-semibold transition-colors ${
                    radius === r && !selection?.polygon ? "bg-blue text-sky on-navy" : "text-muted hover:text-ink"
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
                drawing ? "!bg-blue text-sky on-navy" : "text-ink hover:bg-panel"
              }`}
            >
              <PolygonIcon size={18} />
              <span className="hidden sm:inline">{tr("Draw area")}</span>
            </button>
            <PreferencesMenu className="ml-auto sm:ml-0" buttonClassName={`h-12 sm:px-3 ${chip}`} />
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
              <ul className="mt-3 max-h-[40dvh] space-y-1 lg:max-h-[45dvh] overflow-y-auto">
                {layerMeta.map((l) => <Switch key={l.key} swatch={l.swatch} label={tr(l.label)} on={layers[l.key]} onChange={(on) => setLayers((s) => ({ ...s, [l.key]: on }))} />)}
                {gapMeta.map((g) => <Switch key={g.id} swatch="rounded-sm dr-step-3 bg-(--fill)" label={tr(g.label)} on={gap === g.id} onChange={(on) => switchGap(g.id, on)} />)}
                {openLayers.data?.layers.map((l) => (
                  <Switch
                    key={l.id}
                    swatch={`${l.kind === "point" ? "rounded-full" : "rounded-sm"} dr-open-${l.id} bg-(--open)`}
                    label={nameOf(l, language)}
                    hint={`${tr(l.about)} ${tr(l.limit)}`}
                    on={shownOpen.includes(l.id)}
                    onChange={(on) => setShownOpen((now) => (on ? [...now, l.id] : now.filter((id) => id !== l.id)))}
                  />
                ))}
              </ul>
              <p className="mt-3 border-t border-line pt-3 text-[11px] text-muted max-lg:hidden">{gap ? tr("Stronger color: a new site would reach more people") : tr("Open data, {0} · Click the map to select a spot", facts.data_date)}</p>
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

        {city.error && <div className="absolute inset-x-4 top-36 z-20 mx-auto max-w-sm sm:top-20"><LoadError message={city.error.message} onRetry={city.reload} /></div>}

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
            error={failed?.error && { message: failed.error.message, retry: failed.reload }}
            isDesktop={isDesktop}
            collapsed={panelCollapsed}
            onCollapse={setPanelCollapsed}
            onClose={() => setChosen(null)}
            onHover={setHovered}
            onAnalyze={handleAnalyze}
          />
        )}
      </main>
    </div>
  )
}
