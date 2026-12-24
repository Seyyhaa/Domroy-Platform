import { useMemo } from "react"
import { CITY, toMap } from "@/data/city"
import { getStatic, useData } from "@/lib/api"
import { tr } from "@/lib/i18n"

type Line = [number, number][]
type Shapes = { water: Line[][]; big_roads: Line[]; roads: Line[] }
const draw = (line: Line) => "M" + line.map(([lat, lon]) => { const p = toMap({ lat, lon }); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}` }).join("L")
const names = [
  { name: "Mekong", ...toMap({ lat: 11.592, lon: 104.9495 }), turn: 62 },
  { name: "Tonle Sap", ...toMap({ lat: 11.5905, lon: 104.9215 }), turn: 62 },
  { name: "Bassac", ...toMap({ lat: 11.5475, lon: 104.9385 }), turn: 80 },
]

/** The real rivers and main roads of Phnom Penh. */
export function CityBase({ labels = "" }: { labels?: string }) {
  const { data } = useData("basemap", () => getStatic<Shapes>("basemap.json"))
  const paths = useMemo(() => data && { water: data.water.flat().map((ring) => draw(ring) + "Z").join(""), big: data.big_roads.map(draw).join(""), roads: data.roads.map(draw).join("") }, [data])
  return (
    <>
      <rect x={CITY.left - 900} y={CITY.top - 900} width={CITY.right - CITY.left + 1800} height={CITY.bottom - CITY.top + 1800} className="fill-panel" />
      {paths && (
        <>
          <path d={paths.roads} className="fill-none stroke-street" strokeWidth="3" strokeLinejoin="round" />
          <path d={paths.water} className="fill-water" fillRule="evenodd" />
          <path d={paths.big} className="fill-none stroke-street" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      <g className={`text-[15px] font-medium ${labels}`} textAnchor="middle">
        {names.map((n) => <text key={n.name} x={n.x} y={n.y} transform={`rotate(${n.turn} ${n.x} ${n.y})`} dy="5" className="fill-link">{tr(n.name)}</text>)}
      </g>
    </>
  )
}
