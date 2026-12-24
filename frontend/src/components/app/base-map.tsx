import "leaflet/dist/leaflet.css"
import "maplibre-gl/dist/maplibre-gl.css"
import type L from "leaflet"
import type { StyleSpecification } from "maplibre-gl"
import { useEffect, useState } from "react"
import { Pane, Polygon, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet"
import { getStatic, useData } from "@/lib/api"
import { useMedia } from "@/lib/use-media"
import { useStore } from "@/lib/store"

const key = process.env.NEXT_PUBLIC_CARTO_KEY
export const PHNOM_PENH: L.LatLngTuple = [11.575, 104.87]

type Line = [number, number][]
type Shapes = { city: Line[]; water: Line[][]; big_roads: Line[]; roads: Line[] }
const getShapes = () => getStatic<Shapes>("basemap.json")
/** The real rivers and main roads, for when there are no tiles. */
function DrawnMap() {
  const { data } = useData("basemap", getShapes)
  return data && (
    <>
      <Polyline positions={data.roads} interactive={false} className="dr-road" weight={2} />
      <Polygon positions={data.water} interactive={false} className="dr-water" />
      <Polyline positions={data.big_roads} interactive={false} className="dr-road" weight={5} />
    </>
  )
}

const isInside = (border: Line, lat: number, lon: number) =>
  border.reduce((inside, [aLat, aLon], i) => {
    const [bLat, bLon] = border.at(i - 1)!
    return aLat > lat !== bLat > lat && lon < ((bLon - aLon) * (lat - aLat)) / (bLat - aLat) + aLon ? !inside : inside
  }, false)

const around: Line = [[10, 103], [10, 107], [13, 107], [13, 103]]
/** Keeps a map on Phnom Penh: covers everything outside it, below the pins, and moves back when the city is left. */
export function CityOnly() {
  const { data } = useData("basemap", getShapes)
  const map = useMapEvents({
    moveend: () => {
      const { lat, lng } = map.getCenter()
      if (!data || data.city.some((border) => isInside(border, lat, lng))) return
      const far = ([y, x]: [number, number]) => Math.hypot(y - lat, x - lng)
      const nearest = data.city.flat().reduce((a, b) => (far(b) < far(a) ? b : a))
      /* On the border itself nothing moves, or the map would keep correcting itself. */
      if (far(nearest) > 0.002) map.panTo(nearest)
    },
  })
  return data && (
    <Pane name="outside" style={{ zIndex: 450, pointerEvents: "none" }}>
      <Polygon positions={[around, ...data.city]} interactive={false} className="dr-outside" />
    </Pane>
  )
}

/**
 * Streets, buildings and rivers from OpenFreeMap, which needs no key.
 * Shop and bus icons are left out, because they look like our own places. Names are in Latin letters only:
 * MapLibre can't join Khmer letters, so Khmer names would be spelled wrong.
 */
async function loadStreets(style: string, signal: AbortSignal): Promise<StyleSpecification> {
  const res = await fetch(`https://tiles.openfreemap.org/styles/${style}`, { signal })
  if (!res.ok) throw new Error(`OpenFreeMap: ${res.status}`)
  const spec = await res.json() as StyleSpecification
  const layers = spec.layers.filter((l) => l.type !== "fill-extrusion" && !("source-layer" in l && l["source-layer"] === "poi"))
  for (const l of layers) {
    if (l.type === "symbol" && JSON.stringify(l.layout?.["text-field"] ?? "").includes("name:nonlatin")) {
      l.layout = { ...l.layout, "text-field": ["coalesce", ["get", "name_en"], ["get", "name:latin"]] }
    }
  }
  return { ...spec, layers }
}

/** The street map. Until it is ready, or when it can't load, the drawn map shows. */
function StreetMap({ style }: { style: string }) {
  const map = useMap()
  const [ready, setReady] = useState("")
  useEffect(() => {
    const stop = new AbortController()
    let layer: L.MaplibreGL | undefined
    void (async () => {
      try {
        const [{ maplibreGL }, spec] = await Promise.all([import("@maplibre/maplibre-gl-leaflet"), loadStreets(style, stop.signal)])
        if (stop.signal.aborted) return
        layer = maplibreGL({ style: spec }).addTo(map)
        layer.getMaplibreMap().once("load", () => { if (!stop.signal.aborted) setReady(style) })
      } catch { /* the drawn map stays */ }
    })()
    return () => {
      stop.abort()
      layer?.remove()
    }
  }, [map, style])
  return ready === style ? null : <DrawnMap />
}

/** The background map: CARTO when there is a key for it, and OpenFreeMap otherwise. */
export function Tiles() {
  const { theme } = useStore()
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  const dark = theme === "dark" || (theme === "system" && systemDark)
  if (!key) return <StreetMap style={dark ? "fiord" : "liberty"} />
  const style = dark ? "dark_all" : "rastertiles/voyager"
  return (
    <TileLayer
      key={style}
      url={`https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`}
      attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
      subdomains="abcd"
      maxZoom={20}
    />
  )
}

/** Keeps Leaflet sized correctly when panels open or close. */
export function ResizeWatcher() {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}
