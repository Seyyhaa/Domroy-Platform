import { tr } from "@/lib/i18n"
/** Stylized Phnom Penh map preview (sample data, not real geometry). */
export default function MapPreview() {
  const pois = [
    { x: 232, y: 182, kind: "comp" },
    { x: 300, y: 236, kind: "comp" },
    { x: 196, y: 262, kind: "comp" },
    { x: 318, y: 160, kind: "fac" },
    { x: 252, y: 300, kind: "fac" },
    { x: 172, y: 196, kind: "prop" },
    { x: 338, y: 280, kind: "prop" },
  ]
  return (
    <div className="hero-map-card relative overflow-hidden rounded-lg border border-line bg-panel shadow-[0_40px_80px_-40px_rgb(0_0_0/0.6)]">
      {/* Toolbar */}
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="flex flex-1 items-center gap-2 rounded-md bg-bg px-3 py-2 text-sm text-muted">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-4.2-4.2" />
          </svg>
          {tr("Boeung Keng Kang 1, Phnom Penh")}
        </div>
        <div className="hidden gap-1 sm:flex" role="group" aria-label={tr("Radius")}>
          {["500m", "1km", "2km"].map((r) => (
            <span
              key={r}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                r === "1km" ? "bg-blue text-ink ring-1 ring-sky/40" : "text-muted"
              }`}
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      <svg viewBox="0 0 520 400" className="hero-map-svg block h-auto w-full" role="img" aria-label={tr("Sample map of central Phnom Penh with a 1 km radius around BKK1")}>
        <rect width="520" height="400" fill="var(--bg)" />
        {/* blocks */}
        <g fill="var(--panel)">
          {Array.from({ length: 7 }).map((_, r) =>
            Array.from({ length: 9 }).map((__, c) => (
              <rect key={`${r}-${c}`} x={c * 52 + 6} y={r * 56 + 6} width="42" height="44" rx="4" />
            )),
          )}
        </g>
        {/* rivers */}
        <path d="M520 0 C470 90 440 160 470 250 S500 360 470 400 L520 400Z" fill="var(--blue)" opacity="0.9" />
        <path d="M455 0 C430 60 418 110 432 150" stroke="var(--blue)" strokeWidth="14" fill="none" />
        {/* main roads */}
        <g stroke="var(--line)" strokeWidth="6" fill="none" strokeLinecap="round">
          <path d="M0 116 H440" />
          <path d="M0 284 H460" />
          <path d="M104 0 V400" />
          <path d="M260 0 V400" />
          <path d="M0 400 L380 20" />
        </g>
        {/* park */}
        <rect x="372" y="176" width="42" height="44" rx="6" fill="var(--sky)" opacity="0.18" />

        {/* radius */}
        <circle cx="260" cy="230" r="118" fill="var(--sky)" fillOpacity="0.08" stroke="var(--sky)" strokeWidth="1.5" strokeDasharray="6 6" />
        <circle cx="260" cy="230" r="118" fill="none" stroke="var(--sky)" strokeOpacity="0.25" strokeWidth="10" className="animate-pulse" />

        {pois.map((p, i) =>
          p.kind === "comp" ? (
            <circle key={i} cx={p.x} cy={p.y} r="6" fill="var(--acc)" stroke="var(--deep)" strokeWidth="2" />
          ) : p.kind === "fac" ? (
            <rect key={i} x={p.x - 5} y={p.y - 5} width="10" height="10" rx="2" fill="var(--sky)" stroke="var(--deep)" strokeWidth="2" />
          ) : (
            <path key={i} d={`M${p.x} ${p.y - 7} l7 12 h-14z`} fill="var(--ink)" stroke="var(--deep)" strokeWidth="1.5" />
          ),
        )}

        {/* selected pin */}
        <g transform="translate(260 230)">
          <path d="M0 0 C-12 -16 -14 -22 -14 -28 a14 14 0 0 1 28 0 c0 6 -2 12 -14 28Z" fill="var(--acc)" stroke="var(--deep)" strokeWidth="2" />
          <circle cx="0" cy="-28" r="5" fill="var(--deep)" />
        </g>
      </svg>

      {/* Score card */}
      <div className="hero-score-card absolute bottom-16 left-4 w-56 rounded-lg border border-line bg-bg/95 p-4 backdrop-blur sm:bottom-20 sm:left-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-muted">{tr("Location score")}</p>
            <p className="font-heading text-sm font-bold text-ink">{tr("BKK1 · Café")}</p>
          </div>
          <p className="font-heading text-3xl font-extrabold leading-none text-ink">
            82<span className="text-sm font-semibold text-muted">/100</span>
          </p>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel">
          <div className="hero-score-bar h-full w-[82%] origin-left rounded-full bg-sky" />
        </div>
        <p className="mt-2 text-xs text-muted">{tr("High foot traffic · 6 competitors")}</p>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-acc" />{tr("Competitors")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-sky" />{tr("Facilities")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-0 border-x-[5px] border-b-[9px] border-x-transparent border-b-ink" />{tr("Properties")}</span>
        <span className="ml-auto rounded-full border border-line px-2 py-0.5 text-[11px]">{tr("Sample data")}</span>
      </div>
    </div>
  )
}
