import { tr } from "@/lib/i18n"
import "leaflet/dist/leaflet.css"
import L from "leaflet"
import { useEffect, useMemo, useRef, useState } from "react"
import { Circle, MapContainer, Marker, Polygon, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet"
import { PHNOM_PENH, type LatLng, type Radius } from "./data"
import { pinHtml, poiHtml, vertexHtml, zoomFor, type MapHandle, type MapProps } from "./map-types"

const icon = (html: string) => L.divIcon({ html, className: "dr-icon", iconSize: [0, 0] })
const pinIcon = icon(pinHtml)
const vertexIcon = icon(vertexHtml)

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

function Ready({ onReady }: { onReady: (m: MapHandle) => void }) {
  const map = useMap()
  useEffect(() => onReady({
    flyTo: (center, zoom) => map.flyTo(center, zoom, { duration: 0.6 }),
    zoomIn: () => map.zoomIn(),
    zoomOut: () => map.zoomOut(),
  }), [map, onReady])
  return null
}

/** Commune borders kept in the app, drawn when the street tiles can't be downloaded. */
function Outlines() {
  const [shapes, setShapes] = useState<LatLng[][]>([])
  useEffect(() => {
    let gone = false
    void import("@/data/outlines.json").then((m) => { if (!gone) setShapes(m.default as unknown as LatLng[][]) })
    return () => { gone = true }
  }, [])
  return shapes.length > 0 && (
    <Polygon positions={shapes.map((s) => [s])} className="dr-outline" interactive={false} attribution='Communes: <a href="https://opendevelopmentcambodia.net">Open Development Cambodia</a> (CC BY)' />
  )
}

export default function MapView(props: MapProps) {
  const { dark, center, radius, polygon, draft, drawing, pois, inRange, layers, activeId, onNotice } = props
  const tilesLoaded = useRef(false)
  const [noTiles, setNoTiles] = useState(false)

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
        eventHandlers={{
          tileload: () => { tilesLoaded.current = true; setNoTiles(false) },
          tileerror: () => {
            if (tilesLoaded.current || noTiles) return
            setNoTiles(true)
            onNotice(tr("The street map couldn't load. Showing commune borders instead."))
          },
        }}
      />
      {noTiles && <Outlines />}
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
            <Marker key={i} position={p} icon={vertexIcon} />
          ))}
        </>
      )}

      {visible.map((p) => (
        <Marker
          key={p.id}
          position={p.pos}
          icon={icon(poiHtml(p, p.id === activeId, center !== null && !inRange.has(p.id)))}
          zIndexOffset={p.id === activeId ? 1000 : p.kind === "properties" ? 200 : 0}
          title={tr(p.name)}
          eventHandlers={{
            mouseover: () => props.onPoiHover(p.id),
            mouseout: () => props.onPoiHover(null),
            click: () => { if (p.route) props.onPoiClick(p) },
          }}
        />
      ))}

      {center && <Marker position={center} icon={pinIcon} zIndexOffset={2000} interactive={false} />}
    </MapContainer>
  )
}
