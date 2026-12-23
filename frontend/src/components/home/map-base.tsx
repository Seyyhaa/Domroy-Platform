import { tr } from "@/lib/i18n"
import { rivers } from "@/data/geo"

/** Land, streets and rivers. Shared by the homepage preview and the workspace map. */
export function MapBase({ labels = "" }: { labels?: string }) {
  return (
    <>
      <defs>
        <pattern id="blocks" width="26" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(-7)"><path d="M0 0H26M0 0V20" className="fill-none stroke-street" strokeWidth="3" /></pattern>
        <pattern id="blocks-wide" width="44" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M0 0H44M0 0V34" className="fill-none stroke-street" strokeWidth="3" /></pattern>
      </defs>
      <rect x="-900" y="-720" width="2700" height="2160" className="fill-panel" />
      <path d="M0 0H380C430 90 520 190 610 330 600 440 590 560 560 720H0Z" fill="url(#blocks)" />
      <path d="M400 0H850C790 110 690 200 625 330 530 190 440 90 400 0Z" fill="url(#blocks-wide)" />
      <path d="M612 340C660 440 800 490 900 520V720H560C594 570 606 450 612 340Z" fill="url(#blocks-wide)" />
      <g className="fill-none stroke-street" strokeWidth="9" strokeLinecap="round">
        <path d="M385 60C400 200 425 330 440 720" /><path d="M455 175C480 300 510 420 520 720" />
        <path d="M0 300C140 290 300 292 412 272" /><path d="M0 420C200 415 420 405 590 385" />
        <path d="M225 0C215 190 215 330 260 440 330 560 460 560 575 545" />
      </g>
      <g className="fill-none stroke-water" strokeLinecap="round">{rivers.map((r) => <path key={r.d} d={r.d} strokeWidth={r.width} />)}</g>
      <g className="fill-none stroke-street" strokeLinecap="round">
        <path d="M446 164 512 106C590 70 680 62 800 60" strokeWidth="9" /><path d="M520 560 680 540 860 640" strokeWidth="9" />
      </g>
      <g className={`text-[15px] font-medium ${labels}`} textAnchor="middle">
        <text x="742" y="150" transform="rotate(-52 742 150)" className="fill-link">{tr("Mekong")}</text>
        <text x="432" y="62" transform="rotate(50 432 62)" dy="5" className="fill-link">{tr("Tonle Sap")}</text>
        <text x="600" y="610" transform="rotate(-80 600 610)" dx="6" dy="-14" className="fill-link">{tr("Bassac")}</text>
      </g>
    </>
  )
}
