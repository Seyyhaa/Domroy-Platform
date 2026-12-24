import "leaflet/dist/leaflet.css"
import type L from "leaflet"
import { useEffect } from "react"
import { Polygon, Polyline, TileLayer, useMap } from "react-leaflet"
import { getStatic, useData } from "@/lib/api"
import { useMedia } from "@/lib/use-media"
import { useStore } from "@/lib/store"

const key = process.env.NEXT_PUBLIC_CARTO_KEY
export const PHNOM_PENH: L.LatLngTuple = [11.575, 104.87]

type Line = [number, number][]
/** The real rivers and main roads, for when there are no tiles. */
function DrawnMap() {
  const { data } = useData("basemap", () => getStatic<{ water: Line[][]; big_roads: Line[]; roads: Line[] }>("basemap.json"))
  return data && (
    <>
      <Polyline positions={data.roads} interactive={false} className="dr-road" weight={2} />
      <Polygon positions={data.water} interactive={false} className="dr-water" />
      <Polyline positions={data.big_roads} interactive={false} className="dr-road" weight={5} />
    </>
  )
}

/** The background map. CARTO needs a free key; without one the open data of rivers and roads is drawn. */
export function Tiles() {
  const { theme } = useStore()
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  if (!key) return <DrawnMap />
  const style = theme === "dark" || (theme === "system" && systemDark) ? "dark_all" : "rastertiles/voyager"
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
