import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  PanelRightIcon,
} from "@/components/home/icons"
import { LoadError } from "@/components/app/load-error"
import { formatDistance, type Poi } from "./data"

type Found = { total: number; rows: (Poi & { dist: number })[] }
export type PanelData = {
  name: string
  district: string
  /** null: there is no score for this area or this kind of business. */
  score: number | null
  /** Shows the score in green. */
  high: boolean
  verdict: string
  scoreTitle: string
  reasonsTitle: string
  reasons: string[]
  note?: string
  scopeLabel: string
  competitorsTitle: string
  competitors: Found
  facilities: Found
  properties: Found
  /** Turns Telegram alerts on or off, below the competitors. */
  alert?: ReactNode
}

type Props = {
  data: PanelData
  loading: boolean
  error?: { message: string; retry: () => void }
  isDesktop: boolean
  collapsed: boolean
  onCollapse: (v: boolean) => void
  onClose: () => void
  onHover: (id: string | null) => void
  onAnalyze: () => void
}

function Ring({ value, high }: { value: number; high: boolean }) {
  const r = 30
  const c = 2 * Math.PI * r
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true" className="-rotate-90">
      <circle cx="38" cy="38" r={r} fill="none" stroke="var(--line)" strokeWidth="7" />
      <circle
        cx="38"
        cy="38"
        r={r}
        fill="none"
        stroke={high ? "var(--good)" : "var(--acc)"}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value / 100)}
        className="transition-[stroke-dashoffset] duration-700"
      />
    </svg>
  )
}

function Group({ title, count, actionHref, children }: { title: string; count: number; actionHref?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line px-6 py-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-ink">{title}</h3>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-muted">{tr("{0} in area", count)}</span>
          {actionHref && (
            <Link href={actionHref} className="text-xs font-semibold text-link hover:underline">
              {tr("See all")}
            </Link>
          )}
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-3 text-sm text-muted">{children}</p>
}

function Row({ p, onHover, right }: { p: Poi & { dist: number }; onHover: (id: string | null) => void; right: ReactNode }) {
  return (
    <li
      onMouseEnter={() => onHover(p.id)}
      onMouseLeave={() => onHover(null)}
      className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-panel"
    >
      <span
        className={`size-2.5 shrink-0 ${p.kind === "competitors" ? "rounded-full bg-acc" : p.kind === "facilities" ? "rounded-sm bg-sky" : "rounded-sm bg-ink"}`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{p.name}</p>
        <p className="text-xs text-muted">{tr("{0} away", formatDistance(p.dist))}</p>
      </div>
      <div className="shrink-0 text-right text-xs">{right}</div>
    </li>
  )
}

function Skeleton() {
  return (
    <div className="space-y-4 px-6 py-6" aria-label={tr("Loading location")} role="status">
      <div className="flex items-center gap-4">
        <div className="size-[76px] animate-pulse rounded-full bg-panel" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-1/2 animate-pulse rounded bg-panel" />
          <div className="h-3 w-1/3 animate-pulse rounded bg-panel" />
        </div>
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-10 animate-pulse rounded-lg bg-panel" />
      ))}
    </div>
  )
}

export default function LocationPanel({
  data,
  loading,
  error,
  isDesktop,
  collapsed,
  onCollapse,
  onClose,
  onHover,
  onAnalyze,
}: Props) {
  const [sheetOpen, setSheetOpen] = useState(false)

  const header = (
    <div className="flex items-start gap-3 px-6 pb-4 pt-5">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted">
          {data.district} · {data.scopeLabel}
        </p>
        <h2 className="mt-1 truncate text-xl font-bold text-ink">{data.name}</h2>
      </div>
      {isDesktop && (
        <button
          type="button"
          onClick={() => onCollapse(true)}
          className="grid size-9 place-items-center rounded-lg text-muted hover:bg-panel hover:text-ink"
          aria-label={tr("Hide location panel")}
          title={tr("Hide panel")}
        >
          <ChevronRightIcon size={18} />
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="grid size-9 place-items-center rounded-lg text-muted hover:bg-panel hover:text-ink"
        aria-label={tr("Close location")}
        title={tr("Close")}
      >
        <CloseIcon size={18} />
      </button>
    </div>
  )

  const body = loading ? (
    <Skeleton />
  ) : (
    <>
      {error && <div className="px-6 pb-5"><LoadError message={error.message} onRetry={error.retry} /></div>}
      {(!error || data.score !== null) && <div className="flex items-center gap-4 px-6 pb-5">
        <div className="relative grid place-items-center">
          <Ring value={data.score ?? 0} high={data.high} />
          <span className="absolute font-heading text-2xl font-extrabold text-ink">{data.score ?? "–"}</span>
        </div>
        <div>
          <p className="font-heading text-lg font-bold text-ink">{data.verdict}</p>
          <p className="text-sm text-muted">{data.scoreTitle}</p>
          <Link href="/methodology" className="mt-1 inline-block rounded-full border border-line px-2 py-0.5 text-[11px] text-muted hover:text-ink">{tr("Open data")}</Link>
        </div>
      </div>}

      {/* Without an answer, "0 in area" would be a false statement. */}
      {!error && <>
      <section className="border-t border-line px-6 py-5">
        <h3 className="text-sm font-bold text-ink">{data.reasonsTitle}</h3>
        <ul className="mt-3 space-y-2.5">
          {data.reasons.map((r) => (
            <li key={r} className="flex gap-2.5 text-sm text-muted">
              <CheckIcon size={16} className="mt-0.5 shrink-0 text-link" />
              {r}
            </li>
          ))}
        </ul>
        {data.note && <p className="mt-3 text-xs text-muted">{data.note}</p>}
      </section>

      <Group title={data.competitorsTitle} count={data.competitors.total} actionHref="/competitors">
        {data.competitors.total === 0 ? (
          <Empty>{tr("The open data has no places in this area.")}</Empty>
        ) : (
          <ul>
            {data.competitors.rows.slice(0, 4).map((p) => (
              <Row
                key={p.id}
                p={p}
                onHover={onHover}
                right={
                  <>
                    <span className="font-semibold text-ink">{p.detail}</span>
                    <span className="block text-muted">{p.source}</span>
                  </>
                }
              />
            ))}
          </ul>
        )}
        {data.alert}
      </Group>

      <Group title={tr("Facilities")} count={data.facilities.total}>
        {data.facilities.total === 0 ? (
          <Empty>{tr("No facilities found in this area.")}</Empty>
        ) : (
          <ul>
            {data.facilities.rows.slice(0, 4).map((p) => (
              <Row key={p.id} p={p} onHover={onHover} right={<span className="text-muted">{p.detail}</span>} />
            ))}
          </ul>
        )}
      </Group>

      <Group title={tr("Properties")} count={data.properties.total} actionHref="/marketplace">
        {data.properties.total === 0 ? (
          <Empty>{tr("No listed properties here yet. Try a larger radius.")}</Empty>
        ) : (
          <ul>
            {data.properties.rows.slice(0, 3).map((p) => (
              <Row
                key={p.id}
                p={p}
                onHover={onHover}
                right={
                  <>
                    <span className="font-semibold text-ink">{p.price}</span>
                    <span className="block text-muted">{p.source}</span>
                  </>
                }
              />
            ))}
          </ul>
        )}
      </Group>
      </>}
    </>
  )

  const footer = (
    <div className="shrink-0 border-t border-line bg-bg p-4">
      <button
        type="button"
        disabled={loading}
        onClick={onAnalyze}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-acc px-6 py-3 text-[15px] font-semibold text-deep transition hover:brightness-105 disabled:opacity-60"
      >
        {tr("Analyze location")}
        <ArrowRightIcon size={18} />
      </button>
    </div>
  )

  if (isDesktop) {
    return (
      <>
        <aside
          aria-label={tr("Location details")}
          inert={collapsed}
          className={`absolute bottom-4 right-4 top-20 z-10 flex w-[380px] flex-col overflow-hidden rounded-lg border border-line bg-bg shadow-[0_24px_64px_-24px_rgb(0_0_0/0.45)] transition-[transform,opacity] duration-300 ease-out ${
            collapsed ? "pointer-events-none translate-x-[calc(100%+1rem)] opacity-0" : "translate-x-0 opacity-100"
          }`}
        >
          {header}
          <div className="flex-1 overflow-y-auto">{body}</div>
          {footer}
        </aside>
        {collapsed && (
          <button
            type="button"
            onClick={() => onCollapse(false)}
            className="absolute right-4 top-20 z-10 flex items-center gap-3 rounded-lg border border-line bg-bg py-2 pl-3 pr-4 text-left shadow-lg transition-colors hover:bg-panel"
            aria-label={tr("Show details for {0}", data.name)}
          >
            <PanelRightIcon size={18} className="text-muted" />
            <span>
              <span className="block text-sm font-semibold text-ink">{data.name}</span>
              <span className="block text-xs text-muted">{tr("Score {0} · Show details", data.score ?? "–")}</span>
            </span>
          </button>
        )}
      </>
    )
  }

  // Mobile bottom sheet: peek by default, tap the handle to expand.
  return (
    <aside
      aria-label={tr("Location details")}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-2xl border-t border-line bg-bg shadow-[0_-16px_48px_-16px_rgb(0_0_0/0.4)] transition-[height] duration-300 ease-out ${
        sheetOpen ? "h-[80dvh]" : "h-[260px]"
      }`}
    >
      <button
        type="button"
        onClick={() => setSheetOpen((v) => !v)}
        className="mx-auto mt-2 flex h-6 w-24 items-center justify-center"
        aria-label={sheetOpen ? tr("Collapse details") : tr("Expand details")}
        aria-expanded={sheetOpen}
      >
        <span className="h-1.5 w-10 rounded-full bg-line" />
      </button>
      {header}
      <div className="flex-1 overflow-y-auto">{body}</div>
      {footer}
    </aside>
  )
}
