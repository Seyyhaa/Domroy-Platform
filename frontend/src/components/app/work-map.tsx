import { tr } from "@/lib/i18n"
import { useEffect, useRef, useState } from "react"
import { LuLocateFixed, LuMinus, LuPlus } from "react-icons/lu"
import { MapBase } from "@/components/home/map-base"
import { areas, localName, type Place } from "@/data/engine"
import { MAP_H, MAP_W, UNITS_PER_KM, type Pt } from "@/data/geo"
import { placeName, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

export type Marker = Pt & { id: string; label: string; kind: "direct" | "indirect" | "facility" | "property" }
type View = { k: number; x: number; y: number }
const limit = (v: View): View => {
  const k = Math.max(1, Math.min(5, v.k))
  return { k, x: Math.max(MAP_W * (1 - k), Math.min(0, v.x)), y: Math.max(MAP_H * (1 - k), Math.min(0, v.y)) }
}

/** Set `full` where the map is the page; smaller maps let the page scroll past them. Drag to move, scroll or pinch to zoom, click to choose a point. Arrow keys and + or - also work. */
export function WorkMap({ place, markers = [], active, onActive, onPick, onArea, drawing, heat, areaPins = true, full, className, controlsClass }: {
  place?: Place | null; markers?: Marker[]; active?: string | null; onActive?: (id: string | null) => void
  onPick?: (p: Pt) => void; onArea?: (id: string) => void; drawing?: Pt[] | null; heat?: boolean; areaPins?: boolean; full?: boolean; className?: string; controlsClass?: string
}) {
  const { language } = useStore()
  const svg = useRef<SVGSVGElement>(null)
  const layer = useRef<SVGGElement>(null)
  const pointers = useRef(new Map<number, Pt>())
  const press = useRef<{ start: Pt; moved: boolean; target: Element } | null>(null)
  /* Small maps open close to the chosen place. */
  const home = (): View => {
    if (full || onPick || !place) return { k: 1, x: 0, y: 0 }
    const k = Math.max(1, Math.min(3, 1900 / place.radius))
    return limit({ k, x: MAP_W / 2 - place.x * k, y: MAP_H / 2 - place.y * k })
  }
  const [view, setView] = useState<View>(home)
  useEffect(() => { if (!full && !onPick) setView(home()) }, [place?.id, place?.radius])

  const toLocal = (el: SVGGraphicsElement | null, cx: number, cy: number): Pt => {
    const m = el?.getScreenCTM()
    if (!m) return { x: 0, y: 0 }
    const q = new DOMPoint(cx, cy).matrixTransform(m.inverse())
    return { x: q.x, y: q.y }
  }
  const zoomAt = (factor: number, c: Pt = { x: MAP_W / 2, y: MAP_H / 2 }) =>
    setView((v) => { const k = Math.max(1, Math.min(5, v.k * factor)); return limit({ k, x: c.x - ((c.x - v.x) / v.k) * k, y: c.y - ((c.y - v.y) / v.k) * k }) })

  useEffect(() => {
    const el = svg.current!
    const wheel = (e: WheelEvent) => { if (!full && !e.ctrlKey) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0016), toLocal(el, e.clientX, e.clientY)) }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [])

  type PE = { pointerId: number; clientX: number; clientY: number; target: EventTarget; button: number }
  const down = (e: PE) => {
    if (e.button !== 0) return
    svg.current!.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) press.current = { start: { x: e.clientX, y: e.clientY }, moved: false, target: e.target as Element }
    else if (press.current) press.current.moved = true
  }
  const move = (e: PE) => {
    const before = pointers.current.get(e.pointerId)
    if (!before || !press.current) return
    const now = { x: e.clientX, y: e.clientY }
    if (Math.hypot(now.x - press.current.start.x, now.y - press.current.start.y) > 5) press.current.moved = true
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, q]) => q)
    pointers.current.set(e.pointerId, now)
    if (others.length) {
      const o = others[0], was = Math.hypot(before.x - o.x, before.y - o.y), is = Math.hypot(now.x - o.x, now.y - o.y)
      if (was > 0) zoomAt(is / was, toLocal(svg.current, (now.x + o.x) / 2, (now.y + o.y) / 2))
    } else if (press.current.moved) {
      const a = toLocal(svg.current, before.x, before.y), b = toLocal(svg.current, now.x, now.y)
      setView((v) => limit({ ...v, x: v.x + b.x - a.x, y: v.y + b.y - a.y }))
    }
  }
  const up = (e: PE) => {
    pointers.current.delete(e.pointerId)
    const p = press.current
    if (pointers.current.size || !p) return
    press.current = null
    if (p.moved) return
    const marker = p.target.closest("[data-marker]")?.getAttribute("data-marker")
    const area = p.target.closest("[data-area]")?.getAttribute("data-area")
    if (marker && !drawing) return onActive?.(marker)
    if (area && !drawing && onArea) return onArea(area)
    onPick?.(toLocal(layer.current, e.clientX, e.clientY))
  }
  const key = (e: { key: string; preventDefault: () => void }) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }
    if (step[e.key]) { e.preventDefault(); const [x, y] = step[e.key]; setView((v) => limit({ ...v, x: v.x + x, y: v.y + y })) }
    if (e.key === "+" || e.key === "=") zoomAt(1.3)
    if (e.key === "-") zoomAt(1 / 1.3)
  }

  const s = 1 / view.k
  const hot = markers.find((m) => m.id === active)
  const poly = (pts: Pt[]) => pts.map((q) => `${q.x},${q.y}`).join(" ")
  return (
    <div className={cn("relative overflow-hidden bg-panel", className)}>
      <svg ref={svg} viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="xMidYMid slice" tabIndex={0} role="application"
        aria-label={`${place ? `${localName(place)}. ` : ""}${tr("Map of Phnom Penh. Use arrow keys to move and plus or minus to zoom.")}`}
        className={cn("block h-full w-full select-none", full ? "touch-none" : "touch-pan-y", onPick ? "cursor-crosshair" : "cursor-grab")}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e: PE) => { pointers.current.delete(e.pointerId); press.current = null }} onKeyDown={key}>
        <g ref={layer} transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <MapBase />
          {heat && areas.map((a) => <circle key={a.id} cx={a.x} cy={a.y} r={30 + a.visitors * 0.75} className="fill-link" opacity={0.06 + (a.visitors / 100) * 0.26} />)}
          {place && (place.polygon
            ? <polygon points={poly(place.polygon)} className="fill-tint stroke-link" strokeWidth={2 * s} />
            : <circle cx={place.x} cy={place.y} r={(place.radius / 1000) * UNITS_PER_KM} className="fill-tint stroke-link" strokeWidth={2 * s} />)}
          {place && <circle cx={place.x} cy={place.y} r={8 * s} className="fill-link stroke-bg" strokeWidth={3 * s} />}
          {areaPins && areas.map((a) => (
            <g key={a.id} data-area={a.id} className={onArea && !drawing ? "cursor-pointer" : undefined}>
              <rect x={a.x - 60 * s} y={a.y - 34 * s} width={120 * s} height={44 * s} fill="transparent" />
              <circle cx={a.x} cy={a.y} r={5 * s} className="fill-muted stroke-bg" strokeWidth={2 * s} />
            </g>
          ))}
          {markers.map((m) => {
            const r = (m.id === active ? 9 : 5.5) * s
            const common = { strokeWidth: 1.5 * s }
            return (
              <g key={m.id} data-marker={m.id} className="cursor-pointer" onPointerEnter={() => onActive?.(m.id)} onPointerLeave={() => onActive?.(null)}>
                <circle cx={m.x} cy={m.y} r={13 * s} fill="transparent" />
                {m.kind === "direct" && <circle cx={m.x} cy={m.y} r={r} className="fill-link stroke-bg" {...common} />}
                {m.kind === "indirect" && <circle cx={m.x} cy={m.y} r={r} className="fill-bg stroke-link" strokeWidth={2.5 * s} />}
                {m.kind === "facility" && <rect x={m.x - r * 0.85} y={m.y - r * 0.85} width={r * 1.7} height={r * 1.7} className="fill-muted stroke-bg" {...common} />}
                {m.kind === "property" && <path d={`M${m.x} ${m.y - r * 1.5}l${r * 1.4} ${r * 1.1}v${r * 1.5}h${-r * 2.8}v${-r * 1.5}z`} className="fill-sky stroke-deep" {...common} />}
              </g>
            )
          })}
          {areaPins && areas.map((a) => (
            <text key={a.id} data-area={a.id} x={a.x} y={a.y - 14 * s} textAnchor="middle" style={{ fontSize: `${16 * s}px`, strokeWidth: `${5 * s}px` }}
                className={cn("fill-ink stroke-bg font-medium [paint-order:stroke] [stroke-linejoin:round]", onArea ? "cursor-pointer" : "pointer-events-none")}>{placeName(a, language)}</text>
          ))}
          {hot && <text x={hot.x} y={hot.y - 18 * s} textAnchor="middle" style={{ fontSize: `${15 * s}px`, strokeWidth: `${6 * s}px` }} className="pointer-events-none fill-ink stroke-bg font-semibold [paint-order:stroke] [stroke-linejoin:round]">{hot.label}</text>}
          {drawing && drawing.length > 0 && <>
            <polyline points={poly(drawing)} className="fill-tint stroke-link" strokeWidth={2.5 * s} strokeDasharray={`${8 * s} ${5 * s}`} />
            {drawing.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={6 * s} className="fill-bg stroke-link" strokeWidth={3 * s} />)}
          </>}
        </g>
      </svg>
      <div data-map-controls className={cn("absolute right-3 bottom-3 grid overflow-hidden rounded-lg border border-line bg-bg", controlsClass)}>
        {([[tr("Zoom in"), LuPlus, () => zoomAt(1.5)], [tr("Zoom out"), LuMinus, () => zoomAt(1 / 1.5)], [tr("Reset map"), LuLocateFixed, () => setView(home())]] as const).map(([name, Icon, act]) => (
          <button key={name} type="button" aria-label={name} onClick={act} className="grid size-11 place-items-center border-b border-line last:border-0 hover:bg-panel"><Icon className="size-5" /></button>
        ))}
      </div>
    </div>
  )
}
