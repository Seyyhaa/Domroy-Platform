import "leaflet/dist/leaflet.css"
import type L from "leaflet"
import { useEffect } from "react"
import { TileLayer, useMap } from "react-leaflet"
import { useMedia } from "@/lib/use-media"
import { useStore } from "@/lib/store"

const key = process.env.NEXT_PUBLIC_CARTO_KEY
/** Without the key the map has no streets, so screens draw the Sangkat borders instead. */
export const hasTiles = Boolean(key)
export const PHNOM_PENH: L.LatLngTuple = [11.575, 104.87]

/** The background map. CARTO needs a free key; without one the areas are drawn on a plain background. */
export function Tiles() {
  const { theme } = useStore()
  const systemDark = useMedia("(prefers-color-scheme: dark)")
  if (!key) return null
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
