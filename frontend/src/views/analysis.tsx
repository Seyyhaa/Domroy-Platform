"use client"

import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { LuFileText, LuFolderPlus } from "react-icons/lu"
import { AddToProject, Empty, FootfallChart, ListingCard, Meter, Page, Panel, PlacePicker, ProsCons, ScoreParts, textLink } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { Input } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { analyze, localName, money, radiusLabel, sources, type Analysis } from "@/data/engine"
import { useGo } from "@/lib/routes"
import { addRecent, allListings, newId, placeName, today, update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

const tabs = ["Overview", "Demand", "Competition", "Accessibility", "Properties", "AI Insights"] as const
type Tab = (typeof tabs)[number]

export function AnalysisPage() {
  const state = useStore()
  const { place, category, budget, analyzed } = state
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const a = useMemo(() => analyzed && analyze(analyzed.place, analyzed.category, analyzed.budget, allListings(state)), [analyzed, state.myListings, state.remote])
  const changed = !!analyzed && (analyzed.place.id !== place?.id || analyzed.place.radius !== place?.radius || analyzed.category !== category || (analyzed.budget ?? 0) !== Number(budget || 0))

  const run = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    if (!place) return setError(tr("Choose a location to analyze."))
    if (budget && !(Number(budget) > 0)) return setError(tr("Enter the budget as a number above 0, or leave it empty."))
    setError("")
    setLoading(true)
    timer.current = window.setTimeout(() => {
      addRecent({ id: place.id, label: place.name, route: "/explore", placeId: place.id })
      update({ analyzed: { place, category, budget: budget ? Number(budget) : undefined } })
      setLoading(false)
    }, 600)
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
          : a ? <Results a={a} /> : <Empty title={tr("No results yet")} text={tr("Choose a location and business type, then select Analyze location.")} />}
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
    update((s) => ({ reports: [{ id, title: [a.category.name, "in", a.place.name].join(" "), place: a.place, category: a.category.id, budget: a.budget, status: "Saved", created: today() }, ...s.reports] }))
    toast(tr("Report saved."))
    go(`/reports/${id}`)
  }
  const average = a.competitors.length ? (a.competitors.reduce((s, c) => s + c.rating, 0) / a.competitors.length).toFixed(1) : tr("None")
  const bus = a.counts.find((c) => c.kind === "Bus stop")!.count
  return (
    <div className="grid gap-4">
      <Panel>
        <div className="grid items-center gap-8 md:grid-cols-[auto_1fr_auto]">
          <div className="relative grid size-24 place-items-center">
            <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" className="-rotate-90">
              <circle cx="48" cy="48" r="40" fill="none" stroke="var(--line)" strokeWidth="8" />
              <circle cx="48" cy="48" r="40" fill="none" stroke="var(--acc)" strokeWidth="8" strokeLinecap="round" strokeDasharray={2 * Math.PI * 40} strokeDashoffset={2 * Math.PI * 40 * (1 - a.score / 100)} className="transition-[stroke-dashoffset] duration-700" />
            </svg>
            <p className="absolute text-center font-heading text-3xl leading-none font-extrabold">{a.score}<span className="mt-0.5 block font-sans text-[11px] font-medium text-muted">/ 100</span></p>
          </div>
          <div><h2 className="text-xl font-bold">{tr("{0} for a {1}", a.verdict, a.category.one)}</h2><p className="mt-1 mb-4 text-muted">{placeName(a.place, language)}, {radiusLabel(a.place)}{a.budget ? `, ${tr("budget {0} a month", money(a.budget))}` : ""}</p><ScoreParts a={a} /></div>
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
        {tab === "Overview" && <><Panel><ProsCons a={a} /></Panel><div className="grid gap-4 lg:grid-cols-2"><Panel><FootfallChart a={a} /></Panel><WorkMap className="h-80 rounded-lg border border-line" place={a.place} /></div><Sources /></>}
        {tab === "Demand" && <><Panel title={tr("Who is in the area")}><dl className="grid gap-3">{a.people.map((p) => <Meter key={p.group} label={tr(p.group)} value={p.value} />)}</dl><p className="mt-4 text-sm text-muted">{tr("Scores from 0 to 100 compared with other areas, not head counts.")}</p></Panel><Panel><FootfallChart a={a} /></Panel></>}
        {tab === "Competition" && <>
          <Panel><dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">{[[tr("Competitors"), a.competitors.length], [tr("Direct"), a.direct], [tr("Average rating"), average], [tr("Closest"), a.competitors[0] ? `${a.competitors[0].meters} m` : tr("None")]].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-head text-3xl font-bold">{v}</dd></div>)}</dl></Panel>
          <Panel title={tr("Closest competitors")} action={<Link href="/competitors" className={textLink}>{tr("See all on the map")}</Link>}><ul>{a.competitors.slice(0, 6).map((c) => <li key={c.id} className="grid grid-cols-[1fr_auto_64px] gap-4 border-t border-line py-3 text-[15px]"><span><span className="font-medium">{c.name}</span><span className="block text-muted">{tr(c.type)}, {c.direct ? tr("direct") : tr("indirect")}</span></span><span>{c.rating}</span><span className="text-right tabular-nums">{tr("{0} m", c.meters)}</span></li>)}{!a.competitors.length && <li className="text-muted">{tr("No competitors inside this area.")}</li>}</ul></Panel>
        </>}
        {tab === "Accessibility" && <div className="grid gap-4 lg:grid-cols-2"><Panel title={tr("Getting here")}><dl><Meter label={tr("Access")} value={a.access} strong /></dl><p className="mt-4">{a.access >= 72 ? tr("Main roads and bus stops make this area easy to reach.") : tr("Fewer main roads serve this area, so check parking and turning space on a visit.")} {tr("Bus stops inside the area: {0}.", bus)}</p></Panel><Panel title={tr("Places inside the area")}><dl>{a.counts.map((c) => <Meter key={c.kind} label={tr(c.kind)} value={c.count} max={Math.max(1, ...a.counts.map((x) => x.count))} />)}</dl></Panel></div>}
        {tab === "Properties" && (a.properties.length ? <><p className="text-muted">{a.budget ? tr("{0} of {1} fit your rental budget.", a.affordable.length, a.properties.length) : tr("{0} listed inside this area.", a.properties.length)}</p><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{a.properties.map((l) => <ListingCard key={l.id} listing={l} />)}</ul></> : <Empty title={tr("No properties here yet")} text={tr("Nothing is listed inside this area. Try a wider radius or browse the marketplace.")} action={<LinkButton variant="outline" href="/marketplace">{tr("Browse properties")}</LinkButton>} />)}
        {tab === "AI Insights" && <Panel title={tr("What the data suggests")}><div className="grid max-w-[68ch] gap-4"><p>{tr("{0} scores {1} out of 100 for a {2}: {3}.", localName(a.place), a.score, a.category.one, a.verdict.toLowerCase())} {a.strengths[0]}</p><p>{tr("Plan your busiest shift around {0}, when about {1} people pass each hour.", a.peak.hour, a.peak.people)}</p><p>{a.weaknesses[0]} {a.room < 70 ? tr("Choose something competitors don't offer, such as longer hours or a specialty menu.") : tr("Visit at two different times of day to confirm what you see here.")}</p></div><p className="mt-6 text-sm text-muted">{tr("Sample insight written from fixed rules, not a live AI. Sources: street counts, map places, area profile.")}</p></Panel>}
      </div>
      {adding && <AddToProject item={{ kind: "area", id: a.place.id, place: a.place }} onClose={() => setAdding(false)} />}
    </div>
  )
}
export function Sources() {
  return <Panel title={tr("Data sources")}><ul className="grid gap-x-8 sm:grid-cols-2">{sources.map((s) => <li key={s.name} className="border-t border-line py-3"><span className="font-medium">{tr(s.name)}</span><span className="block text-[15px] text-muted">{tr(s.detail)}</span></li>)}</ul></Panel>
}
