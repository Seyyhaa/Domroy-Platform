import L from "leaflet"
import { useEffect, useMemo } from "react"
import { Circle, GeoJSON, MapContainer, Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet"
import { CityOnly, ResizeWatcher, Tiles } from "@/components/app/base-map"
import { SangkatLines } from "@/components/app/sangkat-lines"
import type { HexMap, HexProps, OpenFeature, Radius, Site } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count } from "@/lib/labels"
import { PHNOM_PENH, type LatLng, type LayerKey, type Poi } from "./data"
import { stepOf, type LayerId } from "./layers"

/** The colored score map with its five best places. It is drawn only when its switch is on. */
export type GapMap = { layer: LayerId; hexes: HexMap; scores: Map<string, number | null>; sites: Site[] }

/** A layer from Open Development Cambodia that is switched on. */
export type OpenShown = { id: string; shapes: GeoJSON.FeatureCollection<GeoJSON.Geometry, OpenFeature> }

type Props = {
  gap: GapMap | null
  center: LatLng | null
  radius: Radius
  polygon: LatLng[] | null
  draft: LatLng[]
  drawing: boolean
  pois: Poi[]
  inRange: Set<string>
  layers: Record<LayerKey, boolean>
  open: OpenShown[]
  activeId: string | null
  onMapClick: (p: LatLng) => void
  onPoiHover: (id: string | null) => void
  onPoiOpen: (p: Poi) => void
  onReady: (map: L.Map) => void
}

const zoomFor: Record<Radius, number> = { 500: 16, 1000: 15, 2000: 14 }

function iconFor(p: Poi, active: boolean, dim: boolean) {
  const cls = `${active ? " is-active" : ""}${dim ? " is-dim" : ""}`
  /* The text goes in as text, never as HTML. */
  const html = document.createElement("span")
  html.className = p.kind === "properties" ? `dr-price${cls}` : `dr-dot ${p.kind === "competitors" ? "dr-comp" : "dr-fac"}${cls}`
  if (p.kind === "properties") html.textContent = p.price ?? ""
  return L.divIcon({ html, className: "dr-icon", iconSize: [0, 0] })
}

const pinIcon = L.divIcon({
  className: "dr-icon",
  iconSize: [0, 0],
  html: '<span class="dr-pin"><span></span></span>',
})

function Events({ onMapClick }: { onMapClick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onMapClick([e.latlng.lat, e.latlng.lng]) })
  return null
}

function FlyTo({ center, radius, polygon }: { center: LatLng | null; radius: Radius; polygon: LatLng[] | null }) {
  const map = useMap()
  useEffect(() => {
    if (polygon && polygon.length > 2) {
      map.flyToBounds(L.latLngBounds(polygon), { padding: [80, 80], duration: 0.8 })
    } else if (center) {
      map.flyTo(center, zoomFor[radius], { duration: 0.8 })
    }
  }, [center, radius, polygon, map])
  return null
}

const credit = 'Data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, <a href="https://overturemaps.org">Overture Maps Foundation</a>, <a href="https://www.worldpop.org">WorldPop</a>'
function Credit() {
  const map = useMap()
  useEffect(() => {
    map.attributionControl.addAttribution(credit)
    return () => { map.attributionControl.removeAttribution(credit) }
  }, [map])
  return null
}

function GapColors({ gap }: { gap: GapMap }) {
  return (
    <>
      {/* Leaflet reads the colors only when it draws, so the key draws them again for another score. */}
      <GeoJSON key={gap.layer} data={gap.hexes} interactive={false} style={(f) => ({ className: `dr-hex dr-step-${stepOf(gap.layer, gap.scores.get((f?.properties as HexProps).hex_id)) ?? "none"}` })} />
      {gap.sites.map((s) => (
        <Marker key={s.hex_id} position={[s.lat, s.lon]} interactive={false} zIndexOffset={1500} icon={L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: `<span class="dr-rank">${s.rank}</span>` })} />
      ))}
    </>
  )
}

/** Names come from open data that anyone can edit, so they go in as text and never as HTML. */
function emptyCard() {
  const card = document.createElement("div")
  const line = (text: string, className = "") => { const el = document.createElement("p"); el.textContent = text; el.className = className; card.append(el) }
  return { card, line }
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
function OpenLayers({ open, drawing }: { open: OpenShown[]; drawing: boolean }) {
  const map = useMap()
  useEffect(() => {
    /* Areas first, then lines, so the points stay on top and can be tapped. */
    const rank = { Polygon: 0, MultiPolygon: 0, MultiLineString: 1, LineString: 1 } as Record<string, number>
    const sorted = [...open].sort((a, b) => (rank[a.shapes.features[0]?.geometry.type] ?? 2) - (rank[b.shapes.features[0]?.geometry.type] ?? 2))
    const group = L.layerGroup(sorted.map(({ id, shapes }) => {
      const area = shapes.features[0]?.geometry.type.endsWith("Polygon")
      return L.geoJSON(shapes, {
        attribution: openCredit, interactive: !area && !drawing, style: { className: `dr-open dr-open-${id}` },
        pointToLayer: (_, at) => L.circleMarker(at, { radius: 6, className: `dr-open dr-open-${id}`, interactive: !drawing, bubblingMouseEvents: false }),
        onEachFeature: (f, l) => { if (!area && !drawing) l.bindPopup(() => openCard(f.properties as OpenFeature), { className: "dr-popup", maxWidth: 260 }) },
      })
    })).addTo(map)
    return () => { group.remove() }
  }, [map, open, drawing])
  return null
}

function Ready({ onReady }: { onReady: (m: L.Map) => void }) {
  const map = useMap()
  useEffect(() => onReady(map), [map, onReady])
  return null
}

export default function MapView(props: Props) {
  const { gap, center, radius, polygon, draft, drawing, pois, inRange, layers, activeId } = props

  const visible = useMemo(() => pois.filter((p) => layers[p.kind]), [pois, layers])

  return (
    <MapContainer
      center={PHNOM_PENH}
      zoom={14}
      minZoom={11}
      zoomControl={false}
      className={`absolute inset-0 z-0 ${drawing ? "cursor-crosshair" : ""}`}
      attributionControl
    >
      <Tiles />
      <CityOnly />
      <Credit />
      {gap && <GapColors gap={gap} />}
      {gap && <SangkatLines />}
      <OpenLayers open={props.open} drawing={drawing} />
      <Events onMapClick={props.onMapClick} />
      <FlyTo center={center} radius={radius} polygon={polygon} />
      <ResizeWatcher />
      <Ready onReady={props.onReady} />

      {center && !polygon && <Circle center={center} radius={radius} className="dr-radius" />}
      {polygon && <Polygon positions={polygon} className="dr-polygon" />}
      {drawing && draft.length > 0 && (
        <>
          <Polyline positions={draft} className="dr-draft" />
          {draft.map((p, i) => (
            <Marker key={i} position={p} icon={L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: '<span class="dr-vertex"></span>' })} />
          ))}
        </>
      )}

      {visible.map((p) => (
        <Marker
          key={p.id}
          position={p.pos}
          icon={iconFor(p, p.id === activeId, center !== null && !inRange.has(p.id))}
          zIndexOffset={p.id === activeId ? 1000 : p.kind === "properties" ? 200 : 0}
          title={p.name}
          eventHandlers={{
            mouseover: () => props.onPoiHover(p.id),
            mouseout: () => props.onPoiHover(null),
            click: () => props.onPoiOpen(p),
          }}
        />
      ))}

      {center && <Marker position={center} icon={pinIcon} zIndexOffset={2000} interactive={false} />}
    </MapContainer>
  )
}
