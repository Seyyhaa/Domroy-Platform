"use client"

import { tr } from "@/lib/i18n"
import { useMemo } from "react"
import { LuCheck } from "react-icons/lu"
import { Empty, Meter, Page, Panel } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Select } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { analyze, areaById, areas, categories, localName, money, placeOf, type Analysis, type CategoryId } from "@/data/engine"
import { allListings, placeName, update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

const lowestRent = (a: Analysis) => { const r = a.properties.filter((p) => p.deal === "rent").map((p) => p.price); return r.length ? Math.min(...r) : null }
const rows: { label: string; value: (a: Analysis) => number | null; low?: boolean; show?: (n: number) => string }[] = [
  { label: "Score", value: (a) => a.score }, { label: "Demand", value: (a) => a.demand }, { label: "Access", value: (a) => a.access }, { label: "Room to compete", value: (a) => a.room },
  { label: "Competitors", value: (a) => a.competitors.length, low: true }, { label: "People at the busiest hour", value: (a) => a.peak.people },
  { label: "Properties", value: (a) => a.properties.length }, { label: "Lowest rent", value: lowestRent, low: true, show: money },
]
export function Compare() {
  const state = useStore()
  const { compare, category, language } = state
  const toast = useToast()
  const list = useMemo(() => compare.map((id) => analyze(placeOf(areaById(id)!), category, undefined, allListings(state))), [compare, category, state.myListings, state.remote])
  const ranked = [...list].sort((a, b) => b.score - a.score)
  const toggle = (id: string) => {
    if (compare.includes(id)) update({ compare: compare.filter((x) => x !== id) })
    else if (compare.length >= 5) toast(tr("You can compare up to 5 areas. Remove one first."))
    else update({ compare: [...compare, id] })
  }
  const best = (r: (typeof rows)[number]) => { const v = list.map(r.value).filter((x): x is number => x !== null); return v.length ? (r.low ? Math.min(...v) : Math.max(...v)) : null }
  const roomiest = [...list].sort((a, b) => a.competitors.length - b.competitors.length)[0]
  const last = ranked[ranked.length - 1]
  const summary = list.length < 2 ? "" : [
    ranked[0].score === ranked[1].score
      ? tr("{0} and {1} tie at {2} for a {3}.", localName(ranked[0].place), localName(ranked[1].place), ranked[0].score, ranked[0].category.one)
      : tr("{0} scores highest at {1} for a {2}, {3} ahead of {4}.", localName(ranked[0].place), ranked[0].score, ranked[0].category.one, ranked[0].score - ranked[1].score, localName(ranked[1].place)),
    tr("{0} has the fewest competitors, with {1}.", localName(roomiest.place), roomiest.competitors.length),
    tr("{0} scores lowest at {1}.", localName(last.place), last.score),
  ].join(" ")
  return (
    <Page title={tr("Compare Areas")} text={tr("Choose 2 to 5 areas. Each one uses a 1 km radius.")}>
      <Panel><div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        <div role="group" aria-label={tr("Areas to compare")} className="flex flex-wrap content-end gap-2">{areas.map((a) => { const on = compare.includes(a.id); return <button key={a.id} type="button" aria-pressed={on} onClick={() => toggle(a.id)} className={cn("flex min-h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors", on ? "border-blue bg-blue text-sky on-navy" : "border-line hover:border-link")}>{on && <LuCheck className="size-4" />}{placeName(a, language)}</button> })}</div>
        <Select label={tr("Business type")} value={category} onChange={(e: { target: { value: string } }) => update({ category: e.target.value as CategoryId })}>{categories.map((c) => <option key={c.id} value={c.id}>{tr(c.name)}</option>)}</Select>
      </div></Panel>
      {list.length < 2 ? <div className="mt-6"><Empty title={tr("Choose at least 2 areas")} text={tr("Select areas above to see them side by side.")} /></div> : (
        <div className="mt-6 grid gap-4">
          <Panel title={tr("Summary")}><p className="max-w-[72ch]" aria-live="polite">{summary}</p></Panel>
          <div className="overflow-x-auto rounded-lg border border-line bg-bg">
            <table className="w-full min-w-max border-collapse text-[15px]">
              <thead><tr className="bg-panel"><th scope="col" className="sticky left-0 bg-panel p-4 text-left font-medium">{tr("Measure")}</th>{list.map((a) => <th key={a.place.id} scope="col" className="p-4 text-left font-head text-base font-bold">{placeName(a.place, language)}</th>)}</tr></thead>
              <tbody>{rows.map((r) => { const top = best(r); return <tr key={r.label} className="border-t border-line"><th scope="row" className="sticky left-0 max-w-32 bg-bg p-4 text-left font-normal text-muted sm:max-w-none">{tr(r.label)}</th>{list.map((a) => { const v = r.value(a); const win = v !== null && v === top; return <td key={a.place.id} className={cn("p-4 tabular-nums", win && "font-bold")}>{v === null ? tr("None listed") : r.show ? r.show(v) : v}{win && <span className="ml-2 rounded-md bg-tint px-2 py-0.5 text-[13px] font-medium">{tr("Best")}</span>}</td> })}</tr> })}</tbody>
            </table>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={tr("Score by area")}><dl className="grid gap-4">{ranked.map((a) => <Meter key={a.place.id} label={placeName(a.place, language)} value={a.score} />)}</dl></Panel>
            <WorkMap className="h-80 rounded-lg border border-line" markers={list.map((a) => ({ id: a.place.id, x: a.place.x, y: a.place.y, label: "", kind: "direct" }))} />
          </div>
        </div>
      )}
    </Page>
  )
}
