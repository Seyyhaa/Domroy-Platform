import { tr } from "@/lib/i18n"
import { useEffect, useRef, useState } from "react"
import { config } from "@/lib/config"
import { PHNOM_PENH, type LatLng } from "./data"
import { loadGoogleMaps, onGoogleFailure, point, type GMap, type GMaps, type GOverlay, type GShape } from "./google-loader"
import { pinHtml, poiHtml, vertexHtml, zoomFor, type MapProps } from "./map-types"

type Pin = { pos: LatLng; html: string; z: number; title?: string; hover?: (on: boolean) => void; click?: () => void }

/** Puts the same HTML pins on Google's map that the standard map uses. */
function addPin(maps: GMaps, map: GMap, pin: Pin): GShape {
  const el = document.createElement("div")
  el.className = "dr-icon"
  el.style.cssText = `position:absolute;width:0;height:0;z-index:${pin.z}`
  el.innerHTML = pin.html
  if (pin.title) el.title = pin.title
  if (pin.hover || pin.click) {
    el.style.cursor = "pointer"
    el.addEventListener("mouseenter", () => pin.hover?.(true))
    el.addEventListener("mouseleave", () => pin.hover?.(false))
    if (pin.click) {
      el.addEventListener("click", pin.click)
      maps.OverlayView.preventMapHitsFrom?.(el)
    }
  } else el.style.pointerEvents = "none"
  const at = new maps.LatLng(pin.pos[0], pin.pos[1])
  class Overlay extends maps.OverlayView {
    onAdd() { this.getPanes()?.overlayMouseTarget.append(el) }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(at)
      if (p) { el.style.left = `${p.x}px`; el.style.top = `${p.y}px` }
    }
    onRemove() { el.remove() }
  }
  const overlay: GOverlay = new Overlay()
  overlay.setMap(map)
  return overlay
}

export default function GoogleMapView({ onFail, ...props }: MapProps & { onFail: (reason: string) => void }) {
  const { dark, center, radius, polygon, draft, drawing, pois, inRange, layers, activeId, onReady } = props
  const box = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState<{ maps: GMaps; map: GMap } | null>(null)
  /* Google keeps its listeners, so they read the newest handlers from here. */
  const latest = useRef(props)
  latest.current = props

  useEffect(() => {
    let gone = false
    const fail = (reason: string) => { if (!gone) { gone = true; onFail(reason) } }
    const stop = onGoogleFailure(fail)
    const el = document.createElement("div")
    el.className = "size-full"
    box.current!.append(el)
    /* A used-up quota or a project problem still loads the script, then covers the map with a message. */
    const watcher = new MutationObserver(() => { if (el.querySelector(".gm-err-container, .dismissButton")) fail("Google showed an error on the map") })
    watcher.observe(el, { childList: true, subtree: true })
    loadGoogleMaps(config.googleKey).then((maps) => {
      if (gone) return
      const map = new maps.Map(el, {
        center: point(latest.current.center ?? PHNOM_PENH), zoom: zoomFor[latest.current.radius], minZoom: 11,
        disableDefaultUI: true, clickableIcons: false, gestureHandling: "greedy", colorScheme: dark ? "DARK" : "LIGHT",
      })
      map.addListener("click", (e) => { if (e.latLng) latest.current.onMapClick([e.latLng.lat(), e.latLng.lng()]) })
      setReady({ maps, map })
      onReady({
        flyTo: (to, zoom) => { map.panTo(point(to)); map.setZoom(zoom) },
        zoomIn: () => map.setZoom((map.getZoom() ?? 14) + 1),
        zoomOut: () => map.setZoom((map.getZoom() ?? 14) - 1),
      })
    }).catch((error: Error) => fail(error.message))
    return () => { gone = true; stop(); watcher.disconnect(); setReady(null); el.remove() }
  }, [dark, onFail, onReady])

  useEffect(() => {
    if (!ready) return
    const { maps, map } = ready
    if (polygon && polygon.length > 2) {
      const bounds = new maps.LatLngBounds()
      polygon.forEach((p) => bounds.extend(point(p)))
      map.fitBounds(bounds, 80)
    } else if (center) { map.panTo(point(center)); map.setZoom(zoomFor[radius]) }
  }, [ready, center, radius, polygon])

  useEffect(() => { ready?.map.setOptions({ draggableCursor: drawing ? "crosshair" : null }) }, [ready, drawing])

  useEffect(() => {
    if (!ready) return
    const { maps, map } = ready
    const css = getComputedStyle(document.documentElement)
    const color = (name: string) => css.getPropertyValue(name).trim()
    const accent = { strokeColor: color("--acc"), strokeWeight: 2.5, fillColor: color("--acc"), fillOpacity: 0.12, clickable: false, map }
    const shapes: GShape[] = []
    if (polygon) shapes.push(new maps.Polygon({ ...accent, paths: polygon.map(point) }))
    else if (center) shapes.push(new maps.Circle({ center: point(center), radius, map, clickable: false, strokeWeight: 2, strokeColor: color(dark ? "--sky" : "--blue"), fillColor: color("--sky"), fillOpacity: 0.12 }))
    if (drawing && draft.length) {
      shapes.push(new maps.Polyline({ ...accent, path: draft.map(point) }))
      draft.forEach((pos) => shapes.push(addPin(maps, map, { pos, html: vertexHtml, z: 30 })))
    }
    if (center) shapes.push(addPin(maps, map, { pos: center, html: pinHtml, z: 20 }))
    return () => shapes.forEach((s) => s.setMap(null))
  }, [ready, center, radius, polygon, drawing, draft, dark])

  useEffect(() => {
    if (!ready) return
    const pins = pois.filter((p) => layers[p.kind]).map((p) => addPin(ready.maps, ready.map, {
      pos: p.pos, html: poiHtml(p, p.id === activeId, center !== null && !inRange.has(p.id)), title: tr(p.name),
      z: p.id === activeId ? 10 : p.kind === "properties" ? 5 : 1,
      hover: (on) => latest.current.onPoiHover(on ? p.id : null),
      click: p.route ? () => latest.current.onPoiClick(p) : undefined,
    }))
    return () => pins.forEach((p) => p.setMap(null))
  }, [ready, pois, layers, activeId, inRange, center])

  /* The box ends above the phone sheet, so Google's logo and terms always show. */
  return <div ref={box} data-map="google" className="absolute inset-x-0 top-0 z-0 bg-panel" style={{ bottom: "var(--map-bottom, 0px)" }} />
}
