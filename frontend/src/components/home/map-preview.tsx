import { useMemo } from "react"
import { getStatic, useData, type HexMap, type Top5 } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count } from "@/lib/labels"
import { stepOf } from "@/workspace/layers"

const W = 520, H = 400
/** Fits the real hexagons into the picture. One degree of longitude is a little shorter than one of latitude here. */
function project(map: HexMap) {
  const squeeze = Math.cos((11.57 * Math.PI) / 180)
  const points = map.features.flatMap((f) => f.geometry.coordinates[0])
  const xs = points.map(([lon]) => lon * squeeze), ys = points.map(([, lat]) => lat)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const k = Math.min((W - 24) / (x1 - x0), (H - 24) / (y1 - y0))
  const dx = (W - (x1 - x0) * k) / 2, dy = (H - (y1 - y0) * k) / 2
  return ([lon, lat]: number[]) => [dx + (lon * squeeze - x0) * k, dy + (y1 - lat) * k].map((n) => n.toFixed(1))
}

/** The real healthcare gap map of Phnom Penh, drawn from the frozen open data. */
export default function MapPreview() {
  const { data } = useData("preview", async () => ({ hexes: await getStatic<HexMap>("hexes.geojson"), top5: await getStatic<Top5>("top5.json") }))
  const drawing = useMemo(() => {
    if (!data) return null
    const at = project(data.hexes)
    return {
      cells: data.hexes.features.map((f) => ({ id: f.properties.hex_id, step: stepOf("clinic", f.properties.gap_score_clinic), points: f.geometry.coordinates[0].map((c) => at(c).join(",")).join(" ") })),
      sites: data.top5.clinic.map((s) => ({ ...s, at: at([s.lon, s.lat]) })),
    }
  }, [data])
  const first = data?.top5.clinic[0]
  return (
    <div className="hero-map-card relative overflow-hidden rounded-lg border border-line bg-panel text-ink shadow-[0_40px_80px_-40px_rgb(0_0_0/0.6)]">
      <p className="border-b border-line px-4 py-3 text-sm font-semibold">{tr("Healthcare gap map of Phnom Penh")}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="hero-map-svg dr-on-navy block h-auto w-full" role="img" aria-label={tr("Map of Phnom Penh with the five best places for a new clinic, all outside the centre")}>
        <rect width={W} height={H} fill="var(--bg)" />
        {drawing?.cells.map((c) => <polygon key={c.id} points={c.points} className={`dr-hex dr-step-${c.step}`} />)}
        {drawing?.sites.map((s) => (
          <g key={s.rank} transform={`translate(${s.at.join(" ")})`}><circle r="11" fill="var(--deep)" stroke="#fff" strokeWidth="2" /><text textAnchor="middle" dy="4.5" fill="#fff" fontSize="13" fontWeight="700">{s.rank}</text></g>
        ))}
      </svg>
      {first && (
        <div className="hero-score-card border-t border-line bg-bg p-4">
          <p className="text-xs text-muted">{tr("Best place for a new clinic")}</p>
          <p className="mt-0.5 font-heading font-bold text-ink">{first.sangkat}: {tr("{0} more people within 1 km", count(first.newly_reached))}</p>
        </div>
      )}
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted">{tr("Data: © OpenStreetMap contributors, Overture Maps Foundation, WorldPop, Open Development Cambodia")}</p>
    </div>
  )
}
