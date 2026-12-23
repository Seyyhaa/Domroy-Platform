import type { LatLng, LayerKey, Poi, Radius } from "./data"

/** What Explore Map needs from a map, whoever draws it. */
export type MapHandle = {
  flyTo: (center: LatLng, zoom: number) => void
  zoomIn: () => void
  zoomOut: () => void
}

/** Both map providers get exactly the same input, so switching provider changes nothing else. */
export type MapProps = {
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
  onPoiClick: (p: Poi) => void
  onReady: (map: MapHandle) => void
  /** The street map can't be shown. The text says what the user sees instead. */
  onNotice: (text: string) => void
}

export const zoomFor: Record<Radius, number> = { 500: 16, 1000: 15, 2000: 14 }

export function poiHtml(p: Poi, active: boolean, dim: boolean) {
  const cls = `${active ? " is-active" : ""}${dim ? " is-dim" : ""}`
  return p.kind === "properties"
    ? `<span class="dr-price${cls}">${p.price?.replace("/mo", "")}</span>`
    : `<span class="dr-dot ${p.kind === "competitors" ? "dr-comp" : "dr-fac"}${cls}"></span>`
}
export const pinHtml = '<span class="dr-pin"><span></span></span>'
export const vertexHtml = '<span class="dr-vertex"></span>'
