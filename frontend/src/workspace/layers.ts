import type { HexProps, Vertical } from "@/lib/api"

/** "clinic", "school", or the id of any place type from the API. */
export type LayerId = string
export const gapLayers: { id: Vertical; label: string }[] = [
  { id: "clinic", label: "Healthcare" },
  { id: "school", label: "Education" },
]
export const isGap = (layer: LayerId): layer is Vertical => layer === "clinic" || layer === "school"

/** The places whose pins show with a layer. Schools in the gap score include kindergartens. */
export const pinTypes = (layer: LayerId) => (layer === "clinic" ? ["health_facility"] : layer === "school" ? ["school", "kindergarten"] : [layer])

/** Upper ends of the color steps. Gap scores bunch near 0, business scores are spread evenly. */
export const steps = { gap: [10, 25, 50, 100], business: [25, 50, 75, 100] } as const

/** 1 to 4 is a color step, 0 is a score of zero, and null has no data. */
export function stepOf(layer: LayerId, value: number | null | undefined) {
  if (value === null || value === undefined) return null
  const ends = steps[isGap(layer) ? "gap" : "business"]
  if (value === 0 && isGap(layer)) return 0
  return ends.findIndex((end) => value <= end) + 1
}
export const gapScore = (hex: HexProps, layer: Vertical) => hex[`gap_score_${layer}`]
