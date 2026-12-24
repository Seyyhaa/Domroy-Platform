import type { GeoJsonObject } from "geojson"
import { useEffect, useState } from "react"
import { GeoJSON } from "react-leaflet"

const credit = 'Boundaries: <a href="https://data.opendevelopmentmekong.net">Open Development Cambodia</a>'

/** Sangkat borders, so the map is readable even without background tiles. */
export function SangkatLines() {
  const [shapes, setShapes] = useState<GeoJsonObject | null>(null)
  useEffect(() => {
    let current = true
    fetch("/data/sangkats.geojson").then((r) => r.json()).then((d: GeoJsonObject) => { if (current) setShapes(d) }).catch(() => { /* the map works without borders */ })
    return () => { current = false }
  }, [])
  return shapes && <GeoJSON data={shapes} interactive={false} attribution={credit} style={{ className: "dr-border" }} />
}
