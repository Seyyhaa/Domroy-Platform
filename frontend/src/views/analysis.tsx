"use client"

import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useState } from "react"
import { LuFileText, LuFolderPlus } from "react-icons/lu"
import { AddToProject, Empty, ListingCard, Meter, Page, Panel, PeopleChart, PlacePicker, ProsCons, ScoreParts, textLink } from "@/components/app/parts"
import { LoadError } from "@/components/app/load-error"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { Input } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { loadAnalysis, localName, money, radiusLabel, sourceNote, sourceOf, sources, useAnalysis, type Analysis } from "@/data/engine"
import { count, meters } from "@/lib/labels"
import { useGo } from "@/lib/routes"
import { addRecent, newId, placeName, today, update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

const tabs = ["Overview", "Demand", "Competition", "Accessibility", "Properties", "AI Insights"] as const
type Tab = (typeof tabs)[number]

export function AnalysisPage() {
  const { place, category, budget, analyzed } = useStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const result = useAnalysis(analyzed)
  const a = result.data
  const loading = busy || result.loading
  const changed = !!analyzed && (analyzed.place.id !== place?.id || analyzed.place.radius !== place?.radius || analyzed.category !== category || (analyzed.budget ?? 0) !== Number(budget || 0))

  const run = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    if (!place) return setError(tr("Choose a location to analyze."))
    if (budget && !(Number(budget) > 0)) return setError(tr("Enter the budget as a number above 0, or leave it empty."))
    setError("")
    setBusy(true)
    const question = { place, category, budget: budget ? Number(budget) : undefined }
    /* The answer is kept, so the results show at once. If it fails, the page shows why. */
    void loadAnalysis(question).catch(() => null).then(() => {
      addRecent({ id: place.id, label: place.name, route: "/explore", place })
      update({ analyzed: question })
      setBusy(false)
    })
  }
  return (
    <Page title={tr("Location Analysis")} text={tr("See if a location suits your business before you commit.")}>
      <form noValidate onSubmit={run}><Panel>
        <PlacePicker><Input label={tr("Budget ($, optional)")} type="number" min="0" inputMode="numeric" placeholder="1500" value={budget} onChange={(e: { target: { value: string } }) => update({ budget: e.target.value })} /></PlacePicker>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={loading}>{loading ? tr("Analyzing...") : tr("Analyze location")}</Button>
          <Link href="/explore" className={textLink}>{tr("Pick a point on the map")}</Link>
          <p aria-live="polite" className="font-medium">{error || (changed && !loading ? tr("Settings changed. Analyze again to update the results.") : "")}</p>
        </div>
      </Panel></form>
      <div className="mt-6" aria-busy={loading}>
        {loading ? <div className="grid gap-4" aria-label={tr("Loading results")}><div className="skeleton h-40" /><div className="grid gap-4 md:grid-cols-2"><div className="skeleton h-64" /><div className="skeleton h-64" /></div></div>
          : result.error ? <LoadError message={result.error.message} onRetry={result.reload} /> : a ? <Results a={a} /> : <Empty title={tr("No results yet")} text={tr("Choose a location and business type, then select Analyze location.")} />}
      </div>
    </Page>
  )
}

function Results({ a }: { a: Analysis }) {
  const go = useGo()
  const { language } = useStore()
  const [tab, setTab] = useState<Tab>("Overview")
  const [adding, setAdding] = useState(false)
  const toast = useToast()
  const save = () => {
    const id = newId()
    update((s) => ({ reports: [{ id, title: [a.type.name, "in", a.place.name].join(" "), place: a.place, category: a.type.id, type: { name: a.type.name, name_km: a.type.name_km }, budget: a.budget, status: "Saved", created: today() }, ...s.reports] }))
    toast(tr("Report saved."))
    go(`/reports/${id}`)
  }
  const bus = a.counts.find((c) => c.kind === "Bus stop")?.count ?? 0
  const perShop = a.detail.residents_per_shop
  return (
    <div className="grid gap-4">
      <Panel>
        <div className="grid items-center gap-8 md:grid-cols-[auto_1fr_auto]">
          <div className="relative grid size-24 place-items-center">
            <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" className="-rotate-90">
              <circle cx="48" cy="48" r="40" fill="none" stroke="var(--line)" strokeWidth="8" />
              <circle cx="48" cy="48" r="40" fill="none" stroke={(a.score ?? 0) >= 75 ? "var(--good)" : "var(--acc)"} strokeWidth="8" strokeLinecap={a.score ? "round" : "butt"} strokeDasharray={2 * Math.PI * 40} strokeDashoffset={2 * Math.PI * 40 * (1 - (a.score ?? 0) / 100)} className="transition-[stroke-dashoffset] duration-700" />
            </svg>
            <p className="absolute text-center font-heading text-3xl leading-none font-extrabold">{a.score ?? "–"}<span className="mt-0.5 block font-sans text-[11px] font-medium text-muted">/ 100</span></p>
          </div>
          <div><h2 className="text-xl font-bold">{a.name}: {a.verdict}</h2><p className="mt-1 mb-4 text-muted">{placeName(a.place, language)}, {radiusLabel(a.place)}{a.budget ? `, ${tr("budget {0} a month", money(a.budget))}` : ""}</p><ScoreParts a={a} /></div>
          <div className="grid gap-2"><Button onClick={save}><LuFileText className="size-5" />{tr("Save report")}</Button><Button variant="outline" onClick={() => setAdding(true)}><LuFolderPlus className="size-5" />{tr("Save to project")}</Button></div>
        </div>
      </Panel>
      <div role="tablist" aria-label={tr("Analysis results")} className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line"
        onKeyDown={(e: { key: string; currentTarget: HTMLElement }) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
          if (!d) return
          const i = (tabs.indexOf(tab) + d + tabs.length) % tabs.length
          setTab(tabs[i]); (e.currentTarget.children[i] as HTMLElement).focus()
        }}>
        {tabs.map((t) => <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={t === tab} aria-controls="tab-panel" tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)} className={cn("min-h-12 shrink-0 border-b-2 px-4 text-[15px] font-medium", t === tab ? "border-link text-ink" : "border-transparent text-muted hover:text-ink")}>{tr(t)}</button>)}
      </div>
      <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`} className="grid gap-4">
        {tab === "Overview" && <><Panel><ProsCons a={a} /></Panel><div className="grid gap-4 lg:grid-cols-2"><Panel><PeopleChart a={a} /></Panel><WorkMap className="h-80 rounded-lg border border-line" place={a.place} /></div><Sources /></>}
        {tab === "Demand" && <><Panel title={tr("Who is in the area")}><dl className="grid gap-3">{a.people.map((p) => <Meter key={p.group} label={p.group} value={p.value} max={Math.max(1, a.people[0].value)} />)}</dl><p className="mt-4 text-sm text-muted">{tr("People living inside the area, estimated by WorldPop for 2025. No open data counts office workers or visitors.")}</p></Panel><Panel><PeopleChart a={a} /></Panel></>}
        {tab === "Competition" && <>
          <Panel><dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">{[[tr("Competitors"), count(a.competitors.length)], [tr("Direct"), count(a.direct)], [tr("Residents per shop"), perShop === null ? tr("No data") : count(perShop)], [tr("Closest"), a.competitors[0] ? meters(a.competitors[0].distance_m) : tr("None")]].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-head text-3xl font-bold">{v}</dd></div>)}</dl></Panel>
          <Panel title={tr("Closest competitors")} action={<Link href="/competitors" className={textLink}>{tr("See all on the map")}</Link>}><ul>{a.competitors.slice(0, 6).map((c) => <li key={c.id} className="grid grid-cols-[1fr_auto_72px] gap-4 border-t border-line py-3 text-[15px]"><span><span className="font-medium">{c.label}</span><span className="block text-muted">{c.typeName}, {c.direct ? tr("direct") : tr("indirect")}</span></span><span className="text-muted">{sourceOf(c)}</span><span className="text-right tabular-nums">{meters(c.distance_m)}</span></li>)}{!a.competitors.length && <li className="text-muted">{tr("No competitors inside this area.")}</li>}</ul></Panel>
        </>}
        {tab === "Accessibility" && <div className="grid gap-4 lg:grid-cols-2"><Panel title={tr("Getting here")}><dl><Meter label={tr("Access")} value={null} strong /></dl><p className="mt-4">{tr("We have no open data for an access score, so check the roads and parking on a visit.")} {tr("Bus stops inside the area: {0}.", bus)}</p></Panel><Panel title={tr("Places inside the area")}><dl>{a.counts.map((c) => <Meter key={c.kind} label={tr(c.kind)} value={c.count} max={Math.max(1, ...a.counts.map((x) => x.count))} />)}</dl></Panel></div>}
        {tab === "Properties" && (a.properties.length ? <><p className="text-muted">{a.budget ? tr("{0} of {1} fit your rental budget.", a.affordable.length, a.properties.length) : tr("{0} listed inside this area.", a.properties.length)}</p><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{a.properties.map((l) => <ListingCard key={l.id} listing={l} />)}</ul></> : <Empty title={a.listed ? tr("No properties here yet") : tr("The listings can't be loaded right now")} text={a.listed ? tr("Nothing is listed inside this area. Try a wider radius or browse the marketplace.") : tr("The rest of the analysis doesn't need them. Please try again later.")} action={<LinkButton variant="outline" href="/marketplace">{tr("Browse properties")}</LinkButton>} />)}
        {tab === "AI Insights" && <Panel title={tr("What the data suggests")}><div className="grid max-w-[68ch] gap-4"><p>{a.score === null ? tr("{0} has no room score for this business type.", localName(a.place)) : tr("{0} has a room score of {1} out of 100 for this business type: {2}.", localName(a.place), a.score, a.verdict.toLowerCase())} {a.strengths[0]}</p><p>{`${a.reasons[0]}. ${a.reasons[2]}.`}</p><p>{a.weaknesses[0]} {a.room !== null && a.room < 50 ? tr("Choose something competitors don't offer, such as longer hours or a specialty menu.") : tr("Visit at two different times of day to confirm what you see here.")}</p></div><p className="mt-6 text-sm text-muted">{tr("Written from fixed rules and open data, not by a live AI. The score is relative to other areas, not a chance of success.")}</p></Panel>}
      </div>
      {adding && <AddToProject item={{ kind: "area", id: a.place.id, place: a.place }} onClose={() => setAdding(false)} />}
    </div>
  )
}
export function Sources() {
  return <Panel title={tr("Data sources")}><ul className="grid gap-x-8 sm:grid-cols-2">{sources.map((s) => <li key={s.name} className="border-t border-line py-3"><span className="font-medium">{tr(s.name)}</span><span className="block text-[15px] text-muted">{tr(s.detail)}</span></li>)}</ul><p className="mt-3 text-sm text-muted">{sourceNote()}</p></Panel>
}
