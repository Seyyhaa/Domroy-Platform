import "leaflet/dist/leaflet.css"
import "maplibre-gl/dist/maplibre-gl.css"
import type L from "leaflet"
import type { StyleSpecification } from "maplibre-gl"
import { useCallback, useEffect, useRef, useState } from "react"
import { Pane, Polygon, Polyline, TileLayer, useMap, useMapEvents, type TileLayerProps } from "react-leaflet"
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

const openCredit = '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org">OpenMapTiles</a>, data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'

const osmTile = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
const osmCredit = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'

/** What a background tells the map: its first streets are here, or it does not work. Both must be stable functions. */
type Background = { dark: boolean; onReady: () => void; onFail: () => void }

/** Pictures of streets. Three that do not load in a row mean the source is down. */
function PictureTiles({ onReady, onFail, ...tile }: Omit<Background, "dark"> & TileLayerProps) {
  const failed = useRef(0)
  return (
    <TileLayer
      {...tile}
      eventHandlers={{
        tileload: () => { failed.current = 0; onReady() },
        tileerror: () => { if (++failed.current === 3) onFail() },
      }}
    />
  )
}

/**
 * OpenStreetMap's own tiles. Their rules let them block a site without notice, and a blocked site gets
 * an "Access blocked" picture with status 200. Only that picture is sent with "no-cache", so one tile is checked first.
 */
function OsmTiles({ dark, onReady, onFail }: Background) {
  const map = useMap()
  const [allowed, setAllowed] = useState(false)
  useEffect(() => {
    const stop = new AbortController()
    const zoom = Math.min(Math.round(map.getZoom()), 19)
    const { x, y } = map.project(map.getCenter(), zoom).divideBy(256).floor()
    const url = osmTile.replace("{z}", `${zoom}`).replace("{x}", `${x}`).replace("{y}", `${y}`)
    fetch(url, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(6000)]) })
      .then((res) => {
        if (!res.ok || res.headers.get("cache-control")?.includes("no-cache")) throw new Error("OpenStreetMap blocked this site")
        setAllowed(true)
      })
      .catch((err) => {
        if (stop.signal.aborted) return
        console.warn("OpenStreetMap tiles do not work, so the map uses another background.", err)
        onFail()
      })
    return () => stop.abort()
  }, [map, onFail])
  /* OpenStreetMap has no dark tiles, so dark mode turns the colors around. */
  return allowed && <PictureTiles key={`${dark}`} url={osmTile} attribution={osmCredit} maxZoom={19} className={dark ? "dr-osm-dark" : ""} onReady={onReady} onFail={onFail} />
}

function CartoTiles({ dark, onReady, onFail }: Background) {
  const style = dark ? "dark_all" : "rastertiles/voyager"
  return (
    <PictureTiles
      key={style}
      url={`https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key ?? "")}`}
      attribution={`${osmCredit}, &copy; <a href="https://carto.com/attributions">CARTO</a>`}
      subdomains="abcd"
      maxZoom={20}
      onReady={onReady}
      onFail={onFail}
    />
  )
}

/** The map library cannot join Khmer letters correctly, so names on the background use Latin letters. */
function latinNames(style: StyleSpecification) {
  for (const layer of style.layers) {
    if (layer.type === "symbol" && layer.layout && JSON.stringify(layer.layout["text-field"] ?? "").includes("name")) {
      layer.layout["text-field"] = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ""]
    }
  }
  return style
}

/** Streets from OpenFreeMap: OpenStreetMap data, no key, no account. */
function OpenTiles({ dark, onReady, onFail }: Background) {
  const map = useMap()
  useEffect(() => {
    const stop = new AbortController()
    let layer: L.MaplibreGL | undefined
    const start = async () => {
      if (!document.createElement("canvas").getContext("webgl2")) throw new Error("This browser has no WebGL")
      const [{ maplibreGL }, style] = await Promise.all([
        import("@maplibre/maplibre-gl-leaflet"),
        fetch(`https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(8000)]) }).then((res) => {
          if (!res.ok) throw new Error(`OpenFreeMap answered ${res.status}`)
          return res.json() as Promise<StyleSpecification>
        }),
      ])
      if (stop.signal.aborted) return
      layer = maplibreGL({ style: latinNames(style), attributionControl: { customAttribution: openCredit } })
      layer.addTo(map)
      const gl = layer.getMaplibreMap()
      const arrived = (e: { tile?: unknown }) => {
        if (!e.tile) return
        gl.off("sourcedata", arrived)
        onReady()
      }
      gl.on("sourcedata", arrived)
    }
    start().catch((err) => { 
      if (stop.signal.aborted) return
      console.warn("OpenFreeMap does not work, so the map shows only rivers and main roads.", err)
      onFail()
    })
    return () => {
      stop.abort()
      layer?.remove()
    }
  }, [map, dark, onReady, onFail])
  return null
}

/** The first one that works is used. CARTO only counts when its key is set. */
const backgrounds = [OsmTiles, ...(key ? [CartoTiles] : []), OpenTiles]

/** The background map. The drawn rivers and roads show until the streets arrive, and stay if no background works. */
export function Tiles() {
  const { theme } = useStore()
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  const [current, setCurrent] = useState(0)
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  const onFail = useCallback(() => { setReady(false); setCurrent((i) => i + 1) }, [])
  const Streets = backgrounds[current]
  return (
    <>
      {!ready && <DrawnMap />}
      {Streets && <Streets dark={theme === "dark" || (theme === "system" && systemDark)} onReady={onReady} onFail={onFail} />}
    </>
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
