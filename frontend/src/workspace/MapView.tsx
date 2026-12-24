import L from "leaflet"
import { useEffect, useMemo } from "react"
import { Circle, GeoJSON, MapContainer, Marker, Polygon, useMap } from "react-leaflet"
import { PHNOM_PENH, ResizeWatcher, Tiles } from "@/components/app/base-map"
import { SangkatLines } from "@/components/app/sangkat-lines"
import type { HexMap, HexProps, Listing, MapPlace, OpenFeature, Radius, Site } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, listingPrice, listingTitle, meters } from "@/lib/labels"
import { stepOf, type LayerId } from "./layers"

type Props = {
  hexes: HexMap
  layer: LayerId
  values: Map<string, number | null>
  selected: HexProps | null
  radius: Radius
  sites: Site[]
  listings: Listing[]
  places: MapPlace[]
  /** The Open Development Cambodia layers that are switched on. */
  open: { id: string; shapes: GeoJSON.FeatureCollection<GeoJSON.Geometry, OpenFeature> }[]
  label: (hex: HexProps) => string
  onSelect: (hex: HexProps | null) => void
  onOpenListing: (id: string) => void
  onReady: (map: L.Map) => void
}

const credit = 'Data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, <a href="https://overturemaps.org">Overture Maps Foundation</a>, <a href="https://www.worldpop.org">WorldPop</a>'

function Ready({ onReady }: { onReady: (m: L.Map) => void }) {
  const map = useMap()
  useEffect(() => onReady(map), [map, onReady])
  return null
}

/** Names come from open data that anyone can edit, so they go in as text and never as HTML. */
function emptyCard() {
  const card = document.createElement("div")
  const line = (text: string, className = "") => { const el = document.createElement("p"); el.textContent = text; el.className = className; card.append(el) }
  return { card, line }
}
function placeCard(p: MapPlace) {
  const { card, line } = emptyCard()
  line(p.name ?? tr("No published name"), "dr-place-name")
  if (p.name_en && p.name_en !== p.name) line(p.name_en)
  line(meters(p.distance_m))
  line(`${tr("Source")}: ${p.sources.join(", ")} (${p.licences.join(", ")})`, "dr-place-source")
  return card
}

function openCard(f: OpenFeature) {
  const { card, line } = emptyCard()
  line(f.type === "piped water area" ? tr("Piped water area") : f.name, "dr-place-name")
  if (f.name_km) line(f.name_km)
  if (f.from && f.to) line(`${f.from} – ${f.to}`)
  if (f.every) line(tr("Every {0}", f.every))
  if (f.pupils && f.classes) line(tr("{0} pupils in {1} classes", count(f.pupils), f.classes))
  if (f.flood_2013) line(tr("Inside the 2013 flood area"))
  if (f.plugs) line([f.plugs, f.hours].filter(Boolean).join(", "))
  if (f.approximate) line(tr("The position is not exact."))
  line(`${tr("Source")}: Open Development Cambodia, ${f.source}, ${f.year} (${f.licence})`, "dr-place-source")
  return card
}

const openCredit = '<a href="https://data.opendevelopmentmekong.net">Open Development Cambodia</a>'
function OpenLayers({ open }: { open: Props["open"] }) {
  const map = useMap()
  useEffect(() => {
    /* Areas first, then lines, so the points stay on top and can be tapped. */
    const rank = { Polygon: 0, MultiPolygon: 0, MultiLineString: 1, LineString: 1 } as Record<string, number>
    const sorted = [...open].sort((a, b) => (rank[a.shapes.features[0]?.geometry.type] ?? 2) - (rank[b.shapes.features[0]?.geometry.type] ?? 2))
    const group = L.layerGroup(sorted.map(({ id, shapes }) => {
      const area = shapes.features[0]?.geometry.type.endsWith("Polygon")
      return L.geoJSON(shapes, {
        attribution: openCredit, interactive: !area, style: { className: `dr-open dr-open-${id}` },
        pointToLayer: (_, at) => L.circleMarker(at, { radius: 6, className: `dr-open dr-open-${id}`, bubblingMouseEvents: false }),
        onEachFeature: (f, l) => { if (!area) l.bindPopup(() => openCard(f.properties as OpenFeature), { className: "dr-popup", maxWidth: 260 }) },
      })
    })).addTo(map)
    return () => { group.remove() }
  }, [map, open])
  return null
}

/** Drawn straight with Leaflet, because one area can have 2,000 places. */
function PlacePins({ places }: { places: MapPlace[] }) {
  const map = useMap()
  useEffect(() => {
    const group = L.layerGroup(places.map((p) => L.circleMarker([p.lat, p.lon], { radius: 5, className: "dr-place", bubblingMouseEvents: false }).bindPopup(() => placeCard(p), { className: "dr-popup", maxWidth: 240 }))).addTo(map)
    return () => { group.remove() }
  }, [map, places])
  return null
}

export default function MapView({ hexes, layer, values, selected, radius, sites, listings, places, open, label, onSelect, onOpenListing, onReady }: Props) {
  const byId = useMemo(() => new Map(hexes.features.map((f) => [f.properties.hex_id, f])), [hexes])
  const shape = selected && byId.get(selected.hex_id)

  /* Leaflet reads these only when it draws the layer, so the key redraws it when they change. */
  const cells = useMemo(() => (
    <GeoJSON
      key={`${layer}-${values.size}`}
      data={hexes}
      attribution={credit}
      style={(f) => {
        const step = stepOf(layer, values.get((f?.properties as HexProps).hex_id))
        return { className: `dr-hex dr-step-${step ?? "none"}` }
      }}
      onEachFeature={(f, l) => {
        const hex = f.properties as HexProps
        l.bindTooltip(() => label(hex), { sticky: true, direction: "top", className: "dr-tip" })
        l.on("click", (e: L.LeafletMouseEvent) => { L.DomEvent.stopPropagation(e); onSelect(hex) })
      }}
    />
  ), [hexes, layer, values, label, onSelect])

  return (
    <MapContainer center={PHNOM_PENH} zoom={11} minZoom={10} zoomControl={false} className="absolute inset-0 z-0">
      <Tiles />
      {cells}
      <SangkatLines />
      <ResizeWatcher />
      <Ready onReady={onReady} />
      {shape && selected && (
        <>
          <Circle center={[selected.lat, selected.lon]} radius={radius} interactive={false} className="dr-radius" />
          <Polygon positions={shape.geometry.coordinates[0].map(([lon, lat]) => [lat, lon])} interactive={false} className="dr-selected" />
        </>
      )}
      <OpenLayers open={open} />
      <PlacePins places={places} />
      {sites.map((s) => {
        const hex = byId.get(s.hex_id)?.properties
        return hex && (
          <Marker
            key={s.hex_id}
            position={[s.lat, s.lon]}
            title={`${s.rank}. ${s.sangkat}`}
            alt={`${s.rank}. ${s.sangkat}`}
            zIndexOffset={1000}
            icon={L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: `<span class="dr-rank">${s.rank}</span>` })}
            eventHandlers={{ click: () => onSelect(hex), keypress: (e) => { if (e.originalEvent.key === "Enter") onSelect(hex) } }}
          />
        )
      })}
      {listings.map((l) => (
        <Marker
          key={l.id}
          position={[l.lat, l.lon]}
          title={listingTitle(l)}
          alt={listingTitle(l)}
          icon={L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: `<span class="dr-price">${listingPrice(l)}</span>` })}
          eventHandlers={{ click: () => onOpenListing(l.id) }}
        />
      ))}
    </MapContainer>
  )
}
