/** Shared shapes for the illustrated Phnom Penh map. 84 map units are about 1 km. */
export type Pt = { x: number; y: number }
export const UNITS_PER_KM = 84
export const MAP_W = 900
export const MAP_H = 720

type Curve = [Pt, Pt, Pt, Pt]
const p = (x: number, y: number): Pt => ({ x, y })
export const rivers: { d: string; width: number; curve: Curve }[] = [
  { curve: [p(380, -30), p(430, 90), p(520, 190), p(612, 335)], width: 44 },
  { curve: [p(870, -40), p(800, 110), p(690, 200), p(628, 335)], width: 86 },
  { curve: [p(625, 335), p(690, 440), p(800, 490), p(960, 530)], width: 92 },
  { curve: [p(612, 340), p(606, 450), p(594, 570), p(562, 760)], width: 38 },
].map((r) => {
  const [a, b, c, d] = r.curve
  return { width: r.width, curve: r.curve as Curve, d: `M${a.x} ${a.y}C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}` }
})

const at = ([a, b, c, d]: Curve, t: number): Pt => {
  const u = 1 - t
  const f = (k: "x" | "y") => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]
  return { x: f("x"), y: f("y") }
}
const banks = rivers.map((r) => ({ width: r.width, pts: Array.from({ length: 61 }, (_, i) => at(r.curve, i / 60)) }))

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const km = (a: Pt, b: Pt) => dist(a, b) / UNITS_PER_KM
export const isWater = (q: Pt, margin = 0) => banks.some((r) => r.pts.some((b) => dist(b, q) < r.width / 2 + margin))
export const onMap = (q: Pt) => q.x > 0 && q.y > 0 && q.x < MAP_W && q.y < MAP_H

export function inPolygon(q: Pt, poly: Pt[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
export const polygonKm2 = (poly: Pt[]) =>
  Math.abs(poly.reduce((sum, a, i) => { const b = poly[(i + 1) % poly.length]; return sum + a.x * b.y - b.x * a.y }, 0)) / 2 / UNITS_PER_KM ** 2
export const centerOf = (poly: Pt[]): Pt => ({
  x: Math.round(poly.reduce((s, a) => s + a.x, 0) / poly.length),
  y: Math.round(poly.reduce((s, a) => s + a.y, 0) / poly.length),
})
