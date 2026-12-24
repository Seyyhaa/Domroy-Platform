import L from "leaflet"
import { useEffect, useMemo } from "react"
import { Circle, GeoJSON, MapContainer, Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet"
import { ResizeWatcher, Tiles, hasTiles } from "@/components/app/base-map"
import { SangkatLines } from "@/components/app/sangkat-lines"
import type { HexMap, HexProps, Radius, Site } from "@/lib/api"
import { PHNOM_PENH, type LatLng, type LayerKey, type Poi } from "./data"
import { stepOf, type LayerId } from "./layers"

/** The colored score map with its five best places. It is drawn only when its switch is on. */
export type GapMap = { layer: LayerId; hexes: HexMap; scores: Map<string, number | null>; sites: Site[] }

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
  activeId: string | null
  onMapClick: (p: LatLng) => void
  onPoiHover: (id: string | null) => void
  onPoiOpen: (p: Poi) => void
  onReady: (map: L.Map) => void
}

const zoomFor: Record<Radius, number> = { 500: 16, 1000: 15, 2000: 14 }

function iconFor(p: Poi, active: boolean, dim: boolean) {
  const cls = `${active ? " is-active" : ""}${dim ? " is-dim" : ""}`
  const html =
    p.kind === "properties"
      ? `<span class="dr-price${cls}">${p.price}</span>`
      : `<span class="dr-dot ${p.kind === "competitors" ? "dr-comp" : "dr-fac"}${cls}"></span>`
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
      <Credit />
      {gap && <GapColors gap={gap} />}
      {(gap || !hasTiles) && <SangkatLines />}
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
