import { tr } from "@/lib/i18n"
import "leaflet/dist/leaflet.css"
import L from "leaflet"
import { useEffect, useMemo } from "react"
import { Circle, MapContainer, Marker, Polygon, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet"
import { PHNOM_PENH, type LatLng, type LayerKey, type Poi, type Radius } from "./data"

type Props = {
  dark: boolean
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
  onReady: (map: L.Map) => void
}

const zoomFor: Record<Radius, number> = { 500: 16, 1000: 15, 2000: 14 }

function iconFor(p: Poi, active: boolean, dim: boolean) {
  const cls = `${active ? " is-active" : ""}${dim ? " is-dim" : ""}`
  const html =
    p.kind === "properties"
      ? `<span class="dr-price${cls}">${p.price?.replace("/mo", "")}</span>`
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

// Keep Leaflet sized correctly when the sidebar opens or closes.
function ResizeWatcher() {
  const map = useMap()
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [map])
  return null
}

function Ready({ onReady }: { onReady: (m: L.Map) => void }) {
  const map = useMap()
  useEffect(() => onReady(map), [map, onReady])
  return null
}

export default function MapView(props: Props) {
  const { dark, center, radius, polygon, draft, drawing, pois, inRange, layers, activeId } = props

  const tiles = dark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"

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
      <TileLayer
        key={tiles}
        url={tiles}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        subdomains="abcd"
        maxZoom={20}
      />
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
          title={tr(p.name)}
          eventHandlers={{
            mouseover: () => props.onPoiHover(p.id),
            mouseout: () => props.onPoiHover(null),
          }}
        />
      ))}

      {center && <Marker position={center} icon={pinIcon} zIndexOffset={2000} interactive={false} />}
    </MapContainer>
  )
}
