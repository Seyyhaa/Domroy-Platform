import { tr } from "@/lib/i18n"
import { lazy, Suspense, useCallback, useState } from "react"
import { config } from "@/lib/config"
import MapView from "./MapView"
import type { MapProps } from "./map-types"

const GoogleMapView = lazy(() => import("./GoogleMapView"))

/** Google already failed on this visit, so don't ask for it again on every page. */
let googleFailed = false

/** Draws the map from NEXT_PUBLIC_MAP_PROVIDER, and uses the standard map when Google can't be shown. */
export default function MapCanvas(props: MapProps) {
  const { onNotice } = props
  const [google, setGoogle] = useState(config.mapProvider === "google" && !googleFailed)
  const onFail = useCallback((reason: string) => {
    googleFailed = true
    console.warn(`Google Maps: ${reason}. Using the standard map.`)
    setGoogle(false)
    onNotice(tr("Google Maps isn't available, so you're seeing the standard map."))
  }, [onNotice])
  if (!google) return <MapView {...props} />
  return (
    <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-panel" />}>
      <GoogleMapView {...props} onFail={onFail} />
    </Suspense>
  )
}
