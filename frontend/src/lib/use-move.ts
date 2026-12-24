import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react"

/** A place on the screen: 0 is the left or top edge, 1 is the right or bottom edge. It fits every screen size. */
export type Spot = { x: number; y: number }
type Drag = { id: number; startX: number; startY: number; left: number; top: number; to: Spot | null }

/** Space kept free at the edges, in pixels. */
const EDGE = 8
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Lets people drag a fixed box around the screen. `spot` is null until the first move, and the box keeps its usual place. */
export function useMove<T extends HTMLElement>({ spot, onMove, top = EDGE }: { spot: Spot | null; onMove: (spot: Spot) => void; top?: number }) {
  const box = useRef<T>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const [live, setLive] = useState<Spot | null>(null)

  const spotAt = (left: number, y: number): Spot => {
    const { offsetWidth, offsetHeight } = box.current!
    const { clientWidth, clientHeight } = document.documentElement
    return {
      x: clamp((left - EDGE) / Math.max(1, clientWidth - offsetWidth - 2 * EDGE)),
      y: clamp((y - top) / Math.max(1, clientHeight - offsetHeight - top - EDGE)),
    }
  }

  const onPointerDown = (e: PointerEvent) => {
    dragged.current = false
    /* A button inside the handle, like Close, keeps its own click. */
    const inner = (e.target as Element).closest("button, a")
    if (inner && inner !== e.currentTarget) return
    if (e.button !== 0 || !e.isPrimary || !box.current) return
    const { left, top } = box.current.getBoundingClientRect()
    drag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, left, top, to: null }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const x = e.clientX - d.startX, y = e.clientY - d.startY
    /* A finger is never quite still, so a small move is still a tap. */
    if (!d.to && Math.hypot(x, y) < (e.pointerType === "mouse" ? 4 : 10)) return
    d.to = spotAt(d.left + x, d.top + y)
    setLive(d.to)
  }
  const end = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.to) return
    dragged.current = true
    onMove(d.to)
    setLive(null)
  }
  /* Letting go after a drag also counts as a click. That one must not open the chat. */
  const onClickCapture = (e: MouseEvent) => {
    if (dragged.current && e.detail > 0) { e.preventDefault(); e.stopPropagation() }
    dragged.current = false
  }
  /** The same without a mouse: the arrow keys. */
  const onKeyDown = (e: KeyboardEvent) => {
    const step = arrows[e.key]
    if (!step || !box.current) return
    e.preventDefault()
    const { left, top } = box.current.getBoundingClientRect()
    onMove(spotAt(left + step[0] * 24, top + step[1] * 24))
  }

  const at = live ?? spot
  const style: CSSProperties | undefined = at ? {
    left: `calc(${EDGE}px + ${at.x} * (100% - ${2 * EDGE}px))`, top: `calc(${top}px + ${at.y} * (100% - ${top + EDGE}px))`,
    right: "auto", bottom: "auto", translate: `${-100 * at.x}% ${-100 * at.y}%`,
  } : undefined

  return {
    box, style, moving: !!live, onKeyDown,
    handle: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture, onDragStart: (e: { preventDefault: () => void }) => e.preventDefault() },
  }
}
