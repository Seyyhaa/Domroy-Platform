/** Links to an area on the Explore map, also while that map is already open. */
export type MapSpot = { layer: string; hex: string | null }

const EVENT = "domroy:show-on-map"

export const mapHref = (layer: string, hex?: string) => `/explore?${new URLSearchParams({ layer, ...(hex && { hex }) })}`

/** Moves the open map. A map screen that doesn't listen is loaded again at the new address. */
export const showOnMap = (href: string) => {
  const q = new URLSearchParams(href.split("?")[1])
  const moved = !window.dispatchEvent(new CustomEvent<MapSpot>(EVENT, { cancelable: true, detail: { layer: q.get("layer") ?? "clinic", hex: q.get("hex") } }))
  if (!moved) window.location.assign(href)
}

export function onShowOnMap(listen: (spot: MapSpot) => void) {
  const heard = (e: Event) => { e.preventDefault(); listen((e as CustomEvent<MapSpot>).detail) }
  window.addEventListener(EVENT, heard)
  return () => window.removeEventListener(EVENT, heard)
}
