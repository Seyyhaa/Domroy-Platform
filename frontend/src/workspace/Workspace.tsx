import type L from "leaflet"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useState } from "react"
import { LuMinus, LuPlus, LuSearch } from "react-icons/lu"
import { SidebarIcon } from "@/components/home/icons"
import { LoadError } from "@/components/app/listing"
import facts from "@/data/facts.json"
import { PIN_LIMIT, getAround, getBusinessMap, getHexes, getOpenArea, getOpenLayers, getOpenShapes, getPlaceTypes, getPlaces, getSangkats, getTop5, useData, type HexProps, type MapPlace, type PlaceTypes, type Radius, type Sangkat, type Site } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { nameOf, sangkatName } from "@/lib/labels"
import { useGo } from "@/lib/routes"
import { update, useStore } from "@/lib/store"
import { useMedia } from "@/lib/use-media"
import { cn } from "@/lib/utils"
import Sidebar from "./Sidebar"
import { gapLayers, gapScore, isGap, pinTypes, steps, type LayerId } from "./layers"
import { AreaPanel, AroundPanel, BusinessIntro, ListingsPanel, OpenDataPanel, Top5Panel, useAreaListings, type Scope } from "./panels"

/* Leaflet needs a browser, so the map is never rendered on the server. */
const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="absolute inset-0 animate-pulse bg-panel" role="status" aria-label={tr("Loading map")} /> })

const chip = "rounded-lg border border-line bg-bg shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)]"
const noSites: Site[] = []
const noPlaces: MapPlace[] = []
const noOpen: { id: string; shapes: Awaited<ReturnType<typeof getOpenShapes>> }[] = []
/** The corners of the hexagon map. */
const cityBounds: L.LatLngBoundsLiteral = [[11.419, 104.721], [11.736, 105.035]]

function Search({ sangkats, onPick }: { sangkats: Sangkat[]; onPick: (s: Sangkat) => void }) {
  const { language } = useStore()
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const q = text.trim().toLowerCase()
  const results = q ? sangkats.filter((s) => [s.name, s.name_km, s.khan].join(" ").toLowerCase().includes(q)).slice(0, 7) : []
  const pick = (s?: Sangkat) => { if (!s) return; onPick(s); setText(""); setOpen(false) }
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <LuSearch className="pointer-events-none absolute top-3.5 left-3.5 size-4.5 text-muted" aria-hidden="true" />
      <input
        type="search" role="combobox" aria-label={tr("Search a Sangkat or Khan")} placeholder={tr("Search a Sangkat or Khan")} aria-expanded={open && !!q} aria-controls="places" aria-activedescendant={open && results[cursor] ? `place-${cursor}` : undefined}
        value={text} onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); setCursor(0) }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)) }
          if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)) }
          if (e.key === "Enter") pick(results[cursor])
          if (e.key === "Escape") setOpen(false)
        }}
        className={cn("h-12 w-full pr-3 pl-10 text-[15px] placeholder:text-muted", chip)}
      />
      {open && q && (
        <ul id="places" role="listbox" className={cn("absolute inset-x-0 top-full z-10 mt-1 overflow-hidden py-1", chip)}>
          {results.map((s, i) => (
            <li key={s.sangkat_id} id={`place-${i}`} role="option" aria-selected={i === cursor} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} onMouseEnter={() => setCursor(i)} className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 text-sm", i === cursor && "bg-panel")}>
              <span className="font-medium">{sangkatName(s, language)}</span><span className="text-xs text-muted">{s.khan}</span>
            </li>
          ))}
          {!results.length && <li className="px-4 py-3 text-sm text-muted">{tr("No Sangkat or Khan matches \"{0}\".", text)}</li>}
        </ul>
      )}
    </div>
  )
}

function Legend({ layer, pins }: { layer: LayerId; pins: string | null }) {
  const ends = steps[isGap(layer) ? "gap" : "business"]
  const rows = [...(isGap(layer) ? [["0", "0"]] : [["none", tr("No data")]]), ...ends.map((end, i) => [String(i + 1), `${i ? ends[i - 1] + 1 : isGap(layer) ? 1 : 0}–${end}`])]
  const title = layer === "clinic" ? tr("Healthcare gap score") : layer === "school" ? tr("Education gap score") : tr("Room to compete")
  return (
    <div className={cn("w-fit px-3 py-2.5 text-xs", chip)}>
      <p className="font-bold">{title}</p>
      <ul className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1">{rows.map(([step, text]) => <li key={step} className="flex items-center gap-1"><span aria-hidden="true" className={`dr-swatch dr-step-${step}`} />{text}</li>)}</ul>
      {pins && <p className="mt-1.5 flex items-center gap-1.5 font-medium"><span aria-hidden="true" className="dr-place-dot" />{pins}</p>}
      <p className="mt-1.5 text-muted max-sm:hidden">{isGap(layer) ? tr("Higher: a new site would reach more people") : tr("Higher: more residents per shop")}</p>
      <p className="text-muted max-sm:hidden">{tr("Open data, updated {0}", facts.data_date)}</p>
    </div>
  )
}

/** Shops come from the API, so a new type shows here without a change to the website. */
function TypePicker({ types, layer, onPick }: { types: PlaceTypes; layer: LayerId; onPick: (id: string) => void }) {
  const { language } = useStore()
  const option = (t: PlaceTypes["place_types"][number]) => <option key={t.id} value={t.id}>{nameOf(t, language)}{t.has_score ? "" : ` (${tr("no score")})`}</option>
  const loose = types.place_types.filter((t) => !types.groups?.some((g) => g.id === t.group))
  return (
    <select aria-label={tr("Shop or business")} value={isGap(layer) ? "" : layer} onChange={(e) => onPick(e.target.value)} className={cn("min-h-10 max-w-52 min-w-0 cursor-pointer rounded-md px-2 text-sm font-semibold", isGap(layer) ? "bg-bg text-muted hover:text-ink" : "bg-blue text-sky on-navy")}>
      <option value="" disabled>{tr("Shop or business")}</option>
      {types.groups?.map((g) => <optgroup key={g.id} label={nameOf(g, language)}>{types.place_types.filter((t) => t.group === g.id).map(option)}</optgroup>)}
      {loose.map(option)}
    </select>
  )
}

const fromAddress = () => {
  const q = new URLSearchParams(window.location.search)
  return { layer: q.get("layer") ?? "clinic", hex: q.get("hex") }
}

export default function Workspace() {
  const go = useGo()
  const isDesktop = useMedia("(min-width: 1024px)")
  const { sidebar, language } = useStore()
  const [mobileMenu, setMobileMenu] = useState(false)
  const menuOpen = isDesktop ? sidebar : mobileMenu
  const setMenu = (open: boolean) => { if (isDesktop) update({ sidebar: open }); else setMobileMenu(open) }

  const [wanted, setLayer] = useState<LayerId>(() => fromAddress().layer)
  const [hexId, setHexId] = useState(() => fromAddress().hex)
  const [radius, setRadius] = useState<Radius>(1000)
  const [scope, setScope] = useState<Scope>("sangkat")
  const [sheetOpen, setSheetOpen] = useState(false)
  const [map, setMap] = useState<L.Map | null>(null)

  const hexes = useData("hexes", getHexes)
  const sangkatList = useData("sangkats", getSangkats)
  const top5 = useData("top5", getTop5)
  const types = useData("types", getPlaceTypes)
  const type = types.data?.place_types.find((t) => t.id === wanted)
  /* An unknown type in the address falls back to healthcare once the list is here. */
  const layer = isGap(wanted) || type || !types.data ? wanted : "clinic"
  const business = useData(type?.has_score ? type.id : null, () => getBusinessMap(layer))

  const sangkats = useMemo(() => new Map(sangkatList.data?.map((s) => [s.sangkat_id, s])), [sangkatList.data])
  const hex = useMemo(() => hexes.data?.features.find((f) => f.properties.hex_id === hexId)?.properties ?? null, [hexes.data, hexId])
  const listings = useAreaListings(hex, scope)
  /* The pins follow the layer until another type is chosen in "What is around here". */
  const [picked, setPicked] = useState<{ layer: LayerId; type: string } | null>(null)
  const pins = picked?.layer === layer ? [picked.type] : pinTypes(layer)
  const around = useData(hex && `${hex.hex_id}-${radius}`, () => getAround(hex!, radius))
  const places = useData(hex && `${pins}-${hex.hex_id}-${radius}`, () => getPlaces(pins, hex!, radius))
  /* Open Development Cambodia layers, off until someone switches them on. */
  const openLayers = useData("open-layers", getOpenLayers)
  const [shownOpen, setShownOpen] = useState<string[]>([])
  const openShapes = useData(shownOpen.length ? shownOpen.join() : null, () => Promise.all(shownOpen.map(async (id) => ({ id, shapes: await getOpenShapes(id) }))))
  const openArea = useData(hex && `${hex.hex_id}-${radius}`, () => getOpenArea(hex!.hex_id, radius))
  const values = useMemo(() => new Map<string, number | null>(isGap(layer)
    ? hexes.data?.features.map((f) => [f.properties.hex_id, gapScore(f.properties, layer)])
    : business.data?.map((b) => [b.hex_id, b.room_score])), [layer, hexes.data, business.data])

  useEffect(() => {
    const q = new URLSearchParams({ layer, ...(hexId && { hex: hexId }) })
    window.history.replaceState(null, "", `/explore?${q}`)
  }, [layer, hexId])

  /* The panel covers part of the map, so both moves aim at the part that stays visible. */
  const flyTo = useCallback((lat: number, lon: number, zoom: number) => {
    if (!map) return
    const { x, y } = map.getSize()
    const shift: [number, number] = isDesktop ? [206, 0] : [0, y * 0.19 - 60]
    map.flyTo(map.unproject(map.project([lat, lon], zoom).add(x > shift[0] * 2 ? shift : [0, 0]), zoom), zoom, { duration: 0.6 })
  }, [map, isDesktop])
  const showCity = useCallback((animate = true) => {
    const { y } = map?.getSize() ?? { y: 0 }
    map?.fitBounds(cityBounds, { animate, paddingTopLeft: isDesktop ? [16, 16] : [8, 124], paddingBottomRight: isDesktop ? [420, 16] : [8, y * 0.38 + 80] })
  }, [map, isDesktop])
  useEffect(() => { showCity(false) }, [showCity])
  useEffect(() => { if (map && hex) flyTo(hex.lat, hex.lon, Math.max(map.getZoom(), 13)) }, [map, hex, flyTo])

  const select = useCallback((h: HexProps | null) => { setHexId(h?.hex_id ?? null) }, [])
  const label = useCallback((h: HexProps) => {
    const value = values.get(h.hex_id)
    const place = sangkatName(sangkats.get(h.sangkat_id), language)
    return `${place}: ${value === undefined || value === null ? tr("No data") : `${value}/100`}`
  }, [values, sangkats, language])
  const pickSangkat = (s: Sangkat) => {
    const inside = hexes.data?.features.map((f) => f.properties).filter((h) => h.sangkat_id === s.sangkat_id) ?? []
    if (inside.length) select(inside.reduce((best, h) => (h.population > best.population ? h : best)))
    else { select(null); flyTo(s.label_lat, s.label_lon, 14) }
  }

  const sites = isGap(layer) ? top5.data?.[layer] ?? noSites : noSites
  const sangkat = hex ? sangkats.get(hex.sangkat_id) : undefined
  const pinName = around.data?.flatMap((g) => g.types).filter((t) => pins.includes(t.id)).map((t) => nameOf(t, language)).join(", ") ?? null
  const openPanel = openLayers.data && <OpenDataPanel info={openLayers.data} shown={shownOpen} onToggle={(id) => setShownOpen((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))} error={openShapes.error} area={hex ? openArea : null} radius={radius} />
  const panels = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {hex ? (
        <>
          <AreaPanel hex={hex} sangkat={sangkat} layer={layer} type={type} radius={radius} onRadius={setRadius} site={sites.find((s) => s.hex_id === hex.hex_id)} draftKhmer={!top5.data?.meta.khmer_approved_by} onClose={() => { select(null); showCity() }} />
          {openPanel}
          <ListingsPanel state={listings} scope={scope} onScope={setScope} sangkat={sangkat} />
          <AroundPanel state={around} shown={pins} onShow={(id) => { setPicked({ layer, type: id }); setSheetOpen(false) }} radius={radius} limited={(places.data?.total ?? 0) > PIN_LIMIT} />
        </>
      ) : !isGap(layer) ? type && <BusinessIntro type={type} />
        : top5.data ? <Top5Panel top5={top5.data} vertical={layer} onOpen={(s) => setHexId(s.hex_id)} />
        : top5.error ? <LoadError message={top5.error.message} onRetry={top5.reload} /> : <div className="skeleton h-96" role="status" aria-label={tr("Loading")} />}
      {!hex && openPanel}
      {!isGap(layer) && types.error && <LoadError message={types.error.message} onRetry={types.reload} />}
      {business.error && <LoadError message={business.error.message} onRetry={business.reload} />}
    </div>
  )

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <Sidebar open={menuOpen} isDesktop={isDesktop} activeRoute="explore" onClose={() => setMenu(false)} />
      <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 outline-none" aria-label={tr("Explore map")}>
        {hexes.data && <MapView hexes={hexes.data} layer={layer} values={values} selected={hex} radius={radius} sites={sites} listings={hex ? listings.data ?? [] : []} places={places.data?.places ?? noPlaces} open={shownOpen.length ? openShapes.data ?? noOpen : noOpen} label={label} onSelect={select} onOpenListing={(id) => go(`/marketplace/${id}`)} onReady={setMap} />}
        {hexes.error && <div className="grid h-full place-items-center p-6"><LoadError message={hexes.error.message} onRetry={hexes.reload} /></div>}

        <div className={cn("pointer-events-none absolute inset-x-0 top-0 z-20 grid gap-2 p-3 sm:p-4", isDesktop && "right-[412px]")}>
          <div className="pointer-events-auto flex gap-2">
            {!menuOpen && <button type="button" onClick={() => setMenu(true)} aria-label={tr("Show sidebar")} className={cn("grid size-12 shrink-0 place-items-center hover:bg-panel", chip)}><SidebarIcon size={20} /></button>}
            <Search sangkats={sangkatList.data ?? []} onPick={pickSangkat} />
          </div>
          <div role="group" aria-label={tr("What to look for")} className={cn("no-scrollbar pointer-events-auto flex w-fit max-w-full gap-1 overflow-x-auto p-1", chip)}>
            {gapLayers.map((l) => (
              <button key={l.id} type="button" aria-pressed={layer === l.id} onClick={() => setLayer(l.id)} className={cn("min-h-10 rounded-md px-3 text-sm font-semibold whitespace-nowrap transition-colors", layer === l.id ? "bg-blue text-sky on-navy" : "text-muted hover:text-ink")}>{tr(l.label)}</button>
            ))}
            {types.data && <TypePicker types={types.data} layer={layer} onPick={setLayer} />}
          </div>
        </div>

        <div className={cn("absolute left-3 z-10 sm:left-4", isDesktop ? "bottom-4" : "bottom-[calc(38dvh+12px)]")}><Legend layer={layer} pins={places.data?.places.length ? pinName : null} /></div>
        {isDesktop && (
          <div className={cn("absolute right-[412px] bottom-8 z-10 flex flex-col overflow-hidden", chip)}>
            <button type="button" onClick={() => map?.zoomIn()} aria-label={tr("Zoom in")} className="grid size-11 place-items-center hover:bg-panel"><LuPlus className="size-4.5" /></button>
            <button type="button" onClick={() => map?.zoomOut()} aria-label={tr("Zoom out")} className="grid size-11 place-items-center border-t border-line hover:bg-panel"><LuMinus className="size-4.5" /></button>
          </div>
        )}

        {isDesktop ? <div className="absolute inset-y-0 right-0 z-10 w-[404px] overflow-y-auto p-4">{panels}</div> : (
          <div className={cn("absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-2xl border-t border-line bg-panel transition-[height] duration-300", sheetOpen ? "h-[82dvh]" : "h-[38dvh]")}>
            <button type="button" onClick={() => setSheetOpen(!sheetOpen)} aria-expanded={sheetOpen} aria-label={sheetOpen ? tr("Collapse details") : tr("Expand details")} className="grid h-8 shrink-0 place-items-center"><span className="h-1.5 w-10 rounded-full bg-muted/50" /></button>
            <div className="flex-1 overflow-y-auto px-3 pb-6">{panels}</div>
          </div>
        )}
      </main>
    </div>
  )
}
