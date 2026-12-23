import { getLanguage } from "@/lib/i18n"
import type { LatLng } from "./data"

/** Only the parts of the Maps JavaScript API that Domroy uses, so no extra types package is needed. */
export type GLatLng = { lat: () => number; lng: () => number }
type Listener = { remove: () => void }
type Point = { lat: number; lng: number }
export type GMap = {
  panTo: (p: Point) => void
  setZoom: (z: number) => void
  getZoom: () => number | undefined
  fitBounds: (b: unknown, padding?: number) => void
  setOptions: (o: object) => void
  addListener: (event: string, fn: (e: { latLng?: GLatLng }) => void) => Listener
}
export type GShape = { setMap: (m: GMap | null) => void }
export type GOverlay = GShape & {
  getPanes: () => { overlayMouseTarget: HTMLElement } | null
  getProjection: () => { fromLatLngToDivPixel: (p: GLatLng) => { x: number; y: number } | null } | undefined
}
export type GMaps = {
  Map: new (el: HTMLElement, o: object) => GMap
  LatLng: new (lat: number, lng: number) => GLatLng
  LatLngBounds: new () => { extend: (p: Point) => void }
  Circle: new (o: object) => GShape
  Polygon: new (o: object) => GShape
  Polyline: new (o: object) => GShape
  OverlayView: { new (): GOverlay; preventMapHitsFrom?: (el: Element) => void }
}

type GoogleWindow = Window & { google?: { maps?: GMaps }; gm_authFailure?: () => void; __domroyMapReady?: () => void }

const failures = new Set<(reason: string) => void>()
/** Google calls gm_authFailure for a bad key, a blocked address or missing billing, even after the script loads. */
export function onGoogleFailure(fn: (reason: string) => void) {
  failures.add(fn)
  return () => { failures.delete(fn) }
}

let loading: Promise<GMaps> | null = null
export function loadGoogleMaps(key: string, timeout = 10_000): Promise<GMaps> {
  if (!key) return Promise.reject(new Error("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is empty"))
  return (loading ??= new Promise<GMaps>((resolve, reject) => {
    const w = window as GoogleWindow
    if (w.google?.maps?.Map) return resolve(w.google.maps)
    const timer = setTimeout(() => reject(new Error("the script took too long")), timeout)
    w.gm_authFailure = () => {
      reject(new Error("the key was refused"))
      failures.forEach((fn) => fn("the key was refused, or billing or the quota needs attention"))
    }
    w.__domroyMapReady = () => {
      clearTimeout(timer)
      if (w.google?.maps?.Map) resolve(w.google.maps)
      else reject(new Error("the script loaded without a map"))
    }
    const script = document.createElement("script")
    script.async = true
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: "weekly", loading: "async", language: getLanguage(), region: "KH", callback: "__domroyMapReady" })}`
    script.onerror = () => { clearTimeout(timer); reject(new Error("the script couldn't be downloaded")) }
    document.head.append(script)
  }))
}

export const point = ([lat, lng]: LatLng): Point => ({ lat, lng })
