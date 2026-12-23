"use client"

import { tr } from "@/lib/i18n"
import { useMemo, useRef, useState } from "react"
import { LuChevronDown, LuChevronUp } from "react-icons/lu"
import { Empty, Page, Panel, PlacePicker } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { Choice, Select } from "@/components/ui/form"
import { analyze, localName } from "@/data/engine"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

type Key = "name" | "meters" | "rating" | "direct"
export function Competitors() {
  const { place, category } = useStore()
  const [kind, setKind] = useState<"all" | "direct" | "indirect">("all")
  const [min, setMin] = useState(0)
  const [sort, setSort] = useState<{ key: Key; up: boolean }>({ key: "meters", up: true })
  const [active, setActive] = useState<string | null>(null)
  const a = useMemo(() => place && analyze(place, category), [place, category])
  const rows = (a?.competitors ?? []).filter((c) => (kind === "all" || c.direct === (kind === "direct")) && c.rating >= min)
    .sort((x, y) => (sort.up ? 1 : -1) * (sort.key === "name" ? x.name.localeCompare(y.name) : Number(x[sort.key]) - Number(y[sort.key])))
  const box = useRef<HTMLDivElement>(null)
  const fromMap = (id: string | null) => {
    setActive(id)
    const row = id && box.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)
    if (row && box.current) box.current.scrollTop = row.offsetTop - 120
  }
  const head = (key: Key, label: string, className?: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.up ? "ascending" : "descending") : "none"} className={cn("bg-panel p-0 text-left font-medium", className)}>
      <button type="button" onClick={() => setSort({ key, up: sort.key === key ? !sort.up : key === "name" || key === "meters" })} className="flex min-h-11 w-full items-center gap-1 px-3">{label}{sort.key === key && (sort.up ? <LuChevronUp className="size-4" /> : <LuChevronDown className="size-4" />)}</button>
    </th>
  )
  return (
    <Page title={tr("Competitors")} text={tr("Point to or select a row to find it on the map, or the other way round.")}>
      <Panel><PlacePicker>
        <Select label={tr("Minimum rating")} value={min} onChange={(e: { target: { value: string } }) => setMin(Number(e.target.value))}><option value={0}>{tr("Any rating")}</option><option value={4}>{tr("4.0 and up")}</option><option value={4.5}>{tr("4.5 and up")}</option></Select>
      </PlacePicker><Choice className="mt-4" label={tr("Competitor type")} hideLabel value={kind} onChange={setKind} options={[{ value: "all", label: tr("All") }, { value: "direct", label: tr("Direct") }, { value: "indirect", label: tr("Indirect") }]} /></Panel>
      {!place || !a ? <div className="mt-6"><Empty title={tr("Choose a location first")} text={tr("Pick an area above, or choose a point on the map.")} action={<LinkButton href="/explore">{tr("Open the map")}</LinkButton>} /></div> : (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
          <WorkMap className="h-80 rounded-lg border border-line xl:sticky xl:top-4 xl:h-[560px]" place={place} active={active} onActive={fromMap}
            markers={rows.map((c) => ({ id: c.id, x: c.x, y: c.y, label: c.name, kind: c.direct ? "direct" : "indirect" }))} />
          <div>
            <p aria-live="polite" className="mb-2 text-sm text-muted">{tr("{0} of {1} competitors shown", rows.length, a.competitors.length)}</p>
            {rows.length ? (
              <div ref={box} className="relative max-h-[528px] overflow-auto rounded-lg border border-line bg-bg">
                <table className="w-full border-collapse text-[15px]">
                  <caption className="sr-only">{tr("Competitors near {0}", localName(place))}</caption>
                  <thead className="sticky top-0 z-10"><tr>{head("name", tr("Name"))}{head("direct", tr("Label"))}{head("meters", tr("Distance"))}{head("rating", tr("Rating"))}</tr></thead>
                  <tbody>{rows.map((c) => (
                    <tr key={c.id} data-row={c.id} onMouseEnter={() => setActive(c.id)} onMouseLeave={() => setActive(null)} className={cn("border-t border-line", active === c.id && "bg-tint")}>
                      <td className="p-0"><button type="button" onFocus={() => setActive(c.id)} onClick={() => setActive(c.id)} className="block min-h-14 w-full px-3 py-2 text-left"><span className="font-medium">{c.name}</span><span className="block text-sm text-muted">{tr(c.type)}</span></button></td>
                      <td className="px-3"><span className={cn("rounded-md border px-2 py-0.5 text-sm", c.direct ? "border-link bg-link text-bg" : "border-link")}>{c.direct ? tr("Direct") : tr("Indirect")}</span></td>
                      <td className="px-3 whitespace-nowrap tabular-nums">{tr("{0} m", c.meters)}</td><td className="px-3 tabular-nums">{c.rating.toFixed(1)}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            ) : <Empty title={tr("No competitors match")} text={tr("Change the filters or choose a wider radius.")} action={<Button variant="outline" onClick={() => { setKind("all"); setMin(0) }}>{tr("Clear filters")}</Button>} />}
          </div>
        </div>
      )}
    </Page>
  )
}
