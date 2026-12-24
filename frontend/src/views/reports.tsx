"use client"

import { tr } from "@/lib/i18n"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { LuArrowLeft, LuCopy, LuEye, LuFileDown, LuFolderPlus, LuPrinter, LuShare2, LuSheet, LuTrash2 } from "react-icons/lu"
import { AddToProject, Empty, Page, PeopleChart, ProsCons, ScoreParts, textLink } from "@/components/app/parts"
import { LoadError } from "@/components/app/load-error"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog, Dialog } from "@/components/ui/dialog"
import { Choice, Textarea } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { listingLine, loadAnalysis, money, radiusLabel, reportTitle, sourceNote, sources, useAnalysis, useScores } from "@/data/engine"
import { ApiError } from "@/lib/api"
import { count as number, meters } from "@/lib/labels"
import { canPrint, copyText, saveFile } from "@/lib/download"
import { reportExcel, reportPdf, reportText } from "@/lib/report-file"
import { useGo } from "@/lib/routes"
import { dateLabel, newId, placeName, today, update, useStore, type Report } from "@/lib/store"
import { cn } from "@/lib/utils"

const COPY = " (copy)"

/** Every action a report offers, used by the list and the viewer. */
function useReportActions() {
  const pathname = usePathname()
  const go = useGo()
  const toast = useToast()
  const [open, setOpen] = useState<{ what: "share" | "delete" | "project"; report: Report } | null>(null)
  const close = () => setOpen(null)
  /** The first download also loads the library and the font, so a second click must not start another one. */
  const [busy, setBusy] = useState(false)
  const download = async (r: Report, kind: "pdf" | "xlsx") => {
    if (busy) return
    setBusy(true)
    toast(tr("Preparing the file..."))
    try {
      const file = await (kind === "pdf" ? reportPdf : reportExcel)(r, await loadAnalysis(r))
      saveFile(`${`Domroy ${r.title}`.replace(/[^\p{L}\p{M}\d ]+/gu, "").slice(0, 80)}.${kind}`, file)
      toast(tr("Report downloaded."))
    } catch (e) {
      toast(tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again."))
    } finally { setBusy(false) }
  }
  const pdf = (r: Report) => download(r, "pdf")
  const excel = (r: Report) => download(r, "xlsx")
  const duplicate = (r: Report) => { update((s) => ({ reports: [{ ...r, id: newId(), title: r.title + COPY, status: "Draft", created: today() }, ...s.reports] })); toast(tr("Copy added as a draft.")) }
  const r = open?.report
  const dialogs = !r ? null : open.what === "project" ? <AddToProject item={{ kind: "report", id: r.id }} onClose={close} />
    : open.what === "delete" ? <ConfirmDialog title={tr("Delete this report?")} text={tr("“{0}” will be removed from your reports and projects. This can't be undone.", reportTitle(r))} action={tr("Delete report")} onClose={close}
        onConfirm={() => { update((s) => ({ reports: s.reports.filter((x) => x.id !== r.id), projects: s.projects.map((p) => ({ ...p, items: p.items.filter((i) => !(i.kind === "report" && i.id === r.id)) })) })); toast(tr("Report deleted.")); if (pathname.startsWith("/reports/")) go("/reports") }} />
    : <ShareDialog report={r} onClose={close} />
  return { pdf, excel, busy, duplicate, dialogs, share: (report: Report) => setOpen({ what: "share", report }), remove: (report: Report) => setOpen({ what: "delete", report }), project: (report: Report) => setOpen({ what: "project", report }) }
}
function ShareDialog({ report, onClose }: { report: Report; onClose: () => void }) {
  const [note, setNote] = useState("")
  const { data, error } = useAnalysis(report)
  const text = data ? reportText(report, data) : error ? tr(error.message) : `${tr("Loading")}...`
  return (
    <Dialog title={tr("Share report")} onClose={onClose}>
      <p className="mb-4 text-muted">{tr("Copy this summary into an email or chat.")}</p>
      <Textarea label={tr("Summary")} readOnly rows={8} value={text} onFocus={(e: { target: { select: () => void } }) => e.target.select()} />
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button disabled={!data} onClick={async () => {
          const ok = await copyText(text)
          setNote(ok ? tr("Copied. The report is marked as shared.") : tr("Your browser blocked copying. Select the text and copy it yourself."))
          if (ok) update((s) => ({ reports: s.reports.map((r) => (r.id === report.id ? { ...r, status: "Shared" } : r)) }))
        }}><LuCopy className="size-5" />{tr("Copy summary")}</Button>
        <p aria-live="polite" className="text-[15px]">{note}</p>
      </div>
    </Dialog>
  )
}

export function Reports() {
  const go = useGo()
  const state = useStore()
  const [q, setQ] = useState("")
  const [status, setStatus] = useState<"All" | Report["status"]>("All")
  const act = useReportActions()
  const { reports, language } = state
  const count = (s: Report["status"]) => reports.filter((r) => r.status === s).length
  const shown = reports.filter((r) => (status === "All" || r.status === status) && [r.title, r.place.name, reportTitle(r)].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
  const score = useScores(shown)
  const buttons = [[tr("View"), LuEye, (r: Report) => go(`/reports/${r.id}`)], [tr("Download PDF"), LuFileDown, act.pdf], [tr("Download Excel"), LuSheet, act.excel], [tr("Share"), LuShare2, act.share], [tr("Duplicate"), LuCopy, act.duplicate], [tr("Save to project"), LuFolderPlus, act.project], [tr("Delete"), LuTrash2, act.remove]] as const
  return (
    <Page title={tr("Reports")} text={tr("Your saved location reports.")} action={<LinkButton href="/analysis">{tr("New report")}</LinkButton>}>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">{[[tr("Total"), reports.length], [tr("Saved"), count("Saved")], [tr("Shared"), count("Shared")], [tr("Draft"), count("Draft")]].map(([k, v]) => <div key={k} className="bg-bg p-4 sm:p-6"><dt className="text-sm text-muted">{tr(String(k))}</dt><dd className="mt-1 font-heading text-3xl font-extrabold">{v}</dd></div>)}</dl>
      <div className="my-6 flex flex-wrap items-center gap-3">
        <input type="search" aria-label={tr("Search reports")} placeholder={tr("Search reports...")} value={q} onChange={(e: { target: { value: string } }) => setQ(e.target.value)} className="min-h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-sm placeholder:text-muted focus:border-link focus:outline-none sm:w-72" />
        <Choice label={tr("Status")} hideLabel value={status} onChange={setStatus} options={(["All", "Saved", "Shared", "Draft"] as const).map((v) => ({ value: v, label: tr(v) }))} />
      </div>
      {!reports.length ? <Empty title={tr("No reports yet")} text={tr("Analyze a location and save the result to see it here.")} action={<LinkButton variant="outline" href="/analysis">{tr("Analyze a location")}</LinkButton>} />
        : !shown.length ? <Empty title={tr("No reports match")} text={tr("Try another word or status.")} action={<Button variant="outline" onClick={() => { setQ(""); setStatus("All") }}>{tr("Clear search")}</Button>} />
        : <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-bg">{shown.map((r, i) => (
          <li key={r.id} className="grid items-center gap-x-5 gap-y-2 p-4 transition-colors hover:bg-panel/40 md:grid-cols-[52px_1fr_auto]">
            <p className="hidden size-12 place-items-center rounded-lg bg-panel font-heading text-xl font-extrabold md:grid" aria-label={tr("Score")}>{score(i)}</p>
            <div className="min-w-0"><Link href={`/reports/${r.id}`} className="font-semibold text-ink hover:text-link hover:underline">{reportTitle(r)}</Link><p className="text-sm text-muted">{placeName(r.place, language)}, {radiusLabel(r.place)} · {tr(r.status)}, {dateLabel(r.created)}</p></div>
            <div className="-ml-2 flex flex-wrap md:ml-0">{buttons.map(([name, Icon, fn]) => <Button key={name} variant="icon" title={tr(name)} aria-label={`${tr(name)}: ${reportTitle(r)}`} onClick={() => fn(r)}><Icon className="size-4.5" /></Button>)}</div>
          </li>))}</ul>}
      {act.dialogs}
    </Page>
  )
}

export function ReportViewer({ id }: { id: string }) {
  const state = useStore()
  const report = state.reports.find((r) => r.id === id)
  const act = useReportActions()
  const result = useAnalysis(report)
  const a = result.data
  if (!report) return <Page title={tr("Report not found")}><Empty title={tr("This report isn't here")} text={tr("It may have been deleted, or saved in another browser.")} action={<LinkButton href="/reports">{tr("Back to reports")}</LinkButton>} /></Page>
  if (!a) return <Page title={reportTitle(report)}>{result.error ? <LoadError message={result.error.message} onRetry={result.reload} /> : <div className="skeleton h-96" role="status" aria-label={tr("Loading")} />}</Page>
  const parts = [["summary", tr("Summary")], ["strengths", tr("Strengths and weaknesses")], ["demand", tr("Demand")], ["competition", tr("Competition")], ["property", tr("Properties")], ["sources", tr("Sources")]] as const
  const jump = (part: string) => document.getElementById(`part-${part}`)?.scrollIntoView({ block: "start" })
  const h = "mb-4 text-xl font-bold"
  const block = "scroll-mt-20 border-t border-line py-8"
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2">
        <LinkButton variant="ghost" className="-ml-4" href="/reports"><LuArrowLeft className="size-4" />{tr("Reports")}</LinkButton>
        <div className="flex flex-wrap gap-1">
          <Button disabled={act.busy} onClick={() => act.pdf(report)}><LuFileDown className="size-5" />{tr("Download PDF")}</Button>
          <Button variant="outline" disabled={act.busy} onClick={() => act.excel(report)}><LuSheet className="size-5" />{tr("Download Excel")}</Button>
          <Button variant="ghost" onClick={() => act.share(report)}><LuShare2 className="size-5" />{tr("Share")}</Button>
          <Button variant="ghost" onClick={() => act.project(report)}><LuFolderPlus className="size-5" />{tr("Save to project")}</Button>
          {canPrint() && <Button variant="ghost" onClick={() => window.print()}><LuPrinter className="size-5" />{tr("Print")}</Button>}
          <Button variant="icon" aria-label={tr("Delete report")} onClick={() => act.remove(report)}><LuTrash2 className="size-5" /></Button>
        </div>
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[180px_1fr]">
        <nav aria-label={tr("Report sections")} className="no-print no-scrollbar flex gap-1 overflow-x-auto xl:sticky xl:top-6 xl:grid">{parts.map(([p, name]) => <button key={p} type="button" onClick={() => jump(p)} className="min-h-10 shrink-0 rounded-lg px-3 text-left text-sm font-medium text-muted hover:bg-panel hover:text-ink">{name}</button>)}</nav>
        <article className="report-page mx-auto w-full max-w-[210mm] rounded-lg border border-line bg-bg px-5 shadow-[0_24px_48px_-32px_rgb(0_0_0/0.35)] sm:px-12">
          <section id="part-summary" className="scroll-mt-20 py-10">
            <h1 className="text-3xl font-bold tracking-[-0.02em]">{reportTitle(report)}</h1>
            <p className="mt-1 text-muted">{radiusLabel(report.place)}. {tr(report.status)}, {dateLabel(report.created)}{report.budget ? `. ${tr("Budget {0} a month", money(report.budget))}` : ""}</p>
            <div className="mt-8 grid items-center gap-8 sm:grid-cols-[auto_1fr]"><p className="font-head text-8xl leading-none font-extrabold">{a.score ?? "–"}<span className="mt-2 block font-sans text-sm font-normal text-muted">{tr("of 100")}</span></p><div><p className="mb-3 text-lg font-bold">{a.name}: {a.verdict}</p><ScoreParts a={a} /></div></div>
            <ul className="mt-8 grid list-disc gap-1 pl-5">{a.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
          <section id="part-strengths" className={block}><h2 className={h}>{tr("Strengths and weaknesses")}</h2><ProsCons a={a} /></section>
          <section id="part-demand" className={block}><h2 className={h}>{tr("Demand")}</h2><PeopleChart a={a} /></section>
          <section id="part-competition" className={block}><h2 className={h}>{tr("Competition")}</h2><p className="mb-4">{tr("{0} competitors, {1} of them direct. The closest are listed here.", number(a.competitors.length), number(a.direct))}</p>
            <WorkMap className="no-print mb-4 h-72 rounded-lg" place={a.place} areaPins={false} markers={a.competitors.map((c) => ({ id: c.id, lat: c.lat, lon: c.lon, label: c.label, kind: c.direct ? "direct" : "indirect" }))} />
            <table className="w-full text-[15px]"><thead><tr className="text-left text-muted"><th className="py-2 font-medium">{tr("Name")}</th><th className="font-medium">{tr("Label")}</th><th className="text-right font-medium">{tr("Distance")}</th></tr></thead><tbody>{a.competitors.slice(0, 8).map((c) => <tr key={c.id} className="border-t border-line"><td className="py-2">{c.label}</td><td>{c.direct ? tr("Direct") : tr("Indirect")}</td><td className="text-right tabular-nums">{meters(c.distance_m)}</td></tr>)}</tbody></table></section>
          <section id="part-property" className={block}><h2 className={h}>{tr("Properties")}</h2>{a.properties.length ? <ul>{a.properties.map((l) => <li key={l.id} className="border-t border-line py-3 first:border-0"><Link href={`/marketplace/${l.id}`} className={textLink}>{listingLine(l).title}</Link><span className="block text-[15px] text-muted">{number(l.size_m2)} m², {listingLine(l).price}</span></li>)}</ul> : <p className="text-muted">{a.listed ? tr("None listed inside this area.") : tr("The listings can't be loaded right now")}</p>}</section>
          <section id="part-sources" className={cn(block, "pb-12")}><h2 className={h}>{tr("Sources")}</h2><ul className="grid list-disc gap-1 pl-5">{sources.map((s) => <li key={s.name}>{tr(s.name)}: {tr(s.detail)}</li>)}</ul><p className="mt-4 text-[15px] text-muted">{sourceNote()}</p></section>
        </article>
      </div>
      {act.dialogs}
    </div>
  )
}
