"use client"

import { tr } from "@/lib/i18n"
import { LuCheck } from "react-icons/lu"
import { LoadError } from "@/components/app/load-error"
import { Empty, Meter, Page, Panel, TypeOptions } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Select } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { areaById, areas, localName, money, placeOf, useAnalyses, usePlaceTypes, type Analysis } from "@/data/engine"
import { count } from "@/lib/labels"
import { placeName, update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

const cheapest = (a: Analysis) => a.properties.filter((p) => p.transaction_type === "rent").sort((x, y) => x.price_usd - y.price_usd)[0]
const rows: { label: string; value: (a: Analysis) => number | null; low?: boolean; show?: (n: number, a: Analysis) => string; none?: (a: Analysis) => string }[] = [
  { label: "Score", value: (a) => a.score }, { label: "Demand", value: (a) => a.demand }, { label: "Access", value: () => null }, { label: "Room to compete", value: (a) => a.room },
  { label: "Competitors", value: (a) => a.competitors.length, low: true }, { label: "People living within 1 km", value: (a) => a.detail.people_within },
  { label: "Properties", value: (a) => (a.listed ? a.properties.length : null) },
  { label: "Lowest rent", value: (a) => cheapest(a)?.price_usd ?? null, low: true, show: (n, a) => money(n) + (cheapest(a)?.is_demo ? ` (${tr("Demo data")})` : ""), none: (a) => (a.listed ? tr("None listed") : tr("No data")) },
]
export function Compare() {
  const { compare, category, language } = useStore()
  const { data: types } = usePlaceTypes()
  const toast = useToast()
  const result = useAnalyses(compare.flatMap((id) => { const area = areaById(id); return area ? [{ place: placeOf(area), category }] : [] }))
  const list = result.data ?? []
  const ranked = [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
  const toggle = (id: string) => {
    if (compare.includes(id)) update({ compare: compare.filter((x) => x !== id) })
    else if (compare.length >= 5) toast(tr("You can compare up to 5 areas. Remove one first."))
    else update({ compare: [...compare, id] })
  }
  const best = (r: (typeof rows)[number]) => { const v = list.map(r.value).filter((x): x is number => x !== null); return v.length ? (r.low ? Math.min(...v) : Math.max(...v)) : null }
  const roomiest = [...list].sort((a, b) => a.competitors.length - b.competitors.length)[0]
  const last = ranked[ranked.length - 1]
  const kind = list[0]?.name
  const summary = list.length < 2 ? "" : [
    ranked[0].score === null || ranked[1].score === null || last.score === null ? tr("There is no room score to compare for this business type.")
      : ranked[0].score === ranked[1].score
        ? tr("{0}: {1} and {2} tie at {3}.", kind, localName(ranked[0].place), localName(ranked[1].place), ranked[0].score)
        : tr("{0}: {1} scores highest at {2}, {3} ahead of {4}.", kind, localName(ranked[0].place), ranked[0].score, ranked[0].score - ranked[1].score, localName(ranked[1].place)),
    tr("{0} has the fewest competitors, with {1}.", localName(roomiest.place), count(roomiest.competitors.length)),
    ...(last.score === null ? [] : [tr("{0} scores lowest at {1}.", localName(last.place), last.score)]),
  ].join(" ")
  return (
    <Page title={tr("Compare Areas")} text={tr("Choose 2 to 5 areas. Each one uses a 1 km radius.")}>
      <Panel><div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        <div role="group" aria-label={tr("Areas to compare")} className="flex flex-wrap content-end gap-2">{areas.map((a) => { const on = compare.includes(a.id); return <button key={a.id} type="button" aria-pressed={on} onClick={() => toggle(a.id)} className={cn("flex min-h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors", on ? "border-blue bg-blue text-sky on-navy" : "border-line hover:border-link")}>{on && <LuCheck className="size-4" />}{placeName(a, language)}</button> })}</div>
        <Select label={tr("Business type")} value={category} onChange={(e: { target: { value: string } }) => update({ category: e.target.value })}><TypeOptions types={types} category={category} /></Select>
      </div></Panel>
      {compare.length < 2 ? <div className="mt-6"><Empty title={tr("Choose at least 2 areas")} text={tr("Select areas above to see them side by side.")} /></div>
        : result.error ? <div className="mt-6"><LoadError message={result.error.message} onRetry={result.reload} /></div>
        : list.length < 2 ? <div className="skeleton mt-6 h-96" role="status" aria-label={tr("Loading")} /> : (
        <div className="mt-6 grid gap-4">
          <Panel title={tr("Summary")}><p className="max-w-[72ch]" aria-live="polite">{summary}</p></Panel>
          <div className="overflow-x-auto rounded-lg border border-line bg-bg">
            <table className="w-full min-w-max border-collapse text-[15px]">
              <thead><tr className="bg-panel"><th scope="col" className="sticky left-0 bg-panel p-4 text-left font-medium">{tr("Measure")}</th>{list.map((a) => <th key={a.place.id} scope="col" className="p-4 text-left font-head text-base font-bold">{placeName(a.place, language)}</th>)}</tr></thead>
              <tbody>{rows.map((r) => { const top = best(r); return <tr key={r.label} className="border-t border-line"><th scope="row" className="sticky left-0 max-w-32 bg-bg p-4 text-left font-normal text-muted sm:max-w-none">{tr(r.label)}</th>{list.map((a) => { const v = r.value(a); const win = v !== null && v === top; return <td key={a.place.id} className={cn("p-4 tabular-nums", win && "font-bold")}>{v === null ? r.none?.(a) ?? tr("No data") : r.show ? r.show(v, a) : count(v)}{win && <span className="ml-2 rounded-md bg-tint px-2 py-0.5 text-[13px] font-medium">{tr("Best")}</span>}</td> })}</tr> })}</tbody>
            </table>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={tr("Score by area")}><dl className="grid gap-4">{ranked.map((a) => <Meter key={a.place.id} label={placeName(a.place, language)} value={a.score} />)}</dl></Panel>
            <WorkMap className="h-80 rounded-lg border border-line" markers={list.map((a) => ({ id: a.place.id, lat: a.place.lat, lon: a.place.lon, label: "", kind: "direct" }))} />
          </div>
        </div>
      )}
    </Page>
  )
}
