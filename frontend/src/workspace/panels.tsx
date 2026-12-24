import Link from "next/link"
import { useState, type ReactNode } from "react"
import { ListingCard, LoadError } from "@/components/app/listing"
import { Choice } from "@/components/ui/form"
import facts from "@/data/facts.json"
import {
  PIN_LIMIT, getAnalysis, getBusiness, getExplanation, getListings, useData,
  type AroundGroup, type BusinessDetail, type PlaceType, type GapMetrics, type HexProps, type Listing, type NearPlace, type OpenArea, type OpenCity, type OpenLayer, type Radius, type Sangkat, type Site, type Top5, type Vertical,
} from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, meters, nameOf, radiusName, sangkatName } from "@/lib/labels"
import { useStore } from "@/lib/store"
import { gapScore, isGap, type LayerId } from "./layers"

const link = "font-semibold text-link underline decoration-line underline-offset-4 hover:decoration-current"
const card = "rounded-lg border border-line bg-bg shadow-[0_24px_64px_-32px_rgb(0_0_0/0.45)]"

const statusText = {
  strong: ["Strong", "Stays in the Top 5 when 10% of the mapped places are removed at random."],
  sensitive: ["Sensitive", "Can change more easily when the data changes."],
  unconfirmed: ["Unconfirmed", "A fact about this site still has to be checked on the ground."],
} as const
export function Status({ status }: { status: Site["status"] }) {
  const [name, meaning] = statusText[status]
  return <span title={tr(meaning)} className="inline-block rounded-md border border-line px-2 py-0.5 text-xs font-medium text-muted">{tr(name)}</span>
}

/* ---------- Top 5 ---------- */
export function Top5Panel({ top5, vertical, onOpen }: { top5: Top5; vertical: Vertical; onOpen: (site: Site) => void }) {
  const clinic = vertical === "clinic"
  const sites = top5[vertical]
  const beyond = clinic ? facts.beyond_clinic : facts.beyond_school
  const pct = clinic ? facts.beyond_clinic_pct : facts.beyond_school_pct
  const total = sites[sites.length - 1].newly_reached_running_total
  return (
    <section className={`${card} p-5`} aria-labelledby="top5">
      <p className="font-head text-3xl font-extrabold tracking-tight">{count(beyond)}</p>
      <p className="mt-1 text-[15px] text-muted">
        {clinic ? tr("people live more than 1 km from a clinic or hospital ({0}%).", pct) : tr("children aged 5 to 17 live more than 1 km from a school ({0}%).", pct)}
      </p>
      <h2 id="top5" className="mt-5 border-t border-line pt-5 text-lg font-bold">{clinic ? tr("Top 5 places for a new clinic") : tr("Top 5 places for a new school")}</h2>
      <p className="mt-1 text-sm text-muted">{clinic ? tr("Together they would reach {0} of these people. Nobody is counted twice.", count(total)) : tr("Together they would reach {0} of these children. Nobody is counted twice.", count(total))}</p>
      <ol className="mt-3 grid gap-1">
        {sites.map((s) => (
          <li key={s.hex_id}>
            <button type="button" onClick={() => onOpen(s)} className="grid w-full grid-cols-[32px_1fr_auto] items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-panel">
              <span className="grid size-8 place-items-center rounded-full bg-blue text-sm font-bold text-sky on-navy">{s.rank}</span>
              <span className="min-w-0"><span className="block truncate font-semibold">{s.sangkat}</span><span className="block truncate text-xs text-muted">{s.khan}</span></span>
              <span className="text-right"><span className="block font-semibold tabular-nums">+{count(s.newly_reached)}</span><Status status={s.status} /></span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted">{tr("Potential service-gap indicator from open data. 1 km is a straight line.")} <Link href="/methodology" className={link}>{tr("How it works")}</Link></p>
    </section>
  )
}

/** Why a type has no score. The API knows the reason. */
const noScore = (type?: PlaceType) => tr(type?.note ?? "This type has no score, so the map has no colors.")

export function BusinessIntro({ type }: { type: PlaceType }) {
  const { language } = useStore()
  return (
    <section className={`${card} p-5`}>
      <h2 className="text-lg font-bold">{nameOf(type, language)}</h2>
      <p className="mt-2 text-[15px] text-muted">{type.has_score ? tr("The score compares residents per shop with every other area in the city. It is relative, not a chance of success.") : noScore(type)}</p>
      <p className="mt-3 text-[15px] font-medium">{type.has_score ? tr("Tap an area to see its competitors.") : tr("Tap an area to see the closest places.")}</p>
    </section>
  )
}

/* ---------- One area ---------- */
function Row({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-4 border-t border-line py-2.5"><dt className="text-sm text-muted">{label}</dt><dd className="text-right font-semibold tabular-nums">{value}</dd></div>
}

function Nearest({ title, places }: { title: string; places: NearPlace[] }) {
  return (
    <div className="mt-4">
      <h3 className="text-sm font-bold">{title}</h3>
      <ul className="mt-1">
        {places.slice(0, 5).map((p) => (
          <li key={p.id} className="flex justify-between gap-4 py-1 text-sm"><span className="min-w-0 truncate">{p.name ?? tr("No published name")}</span><span className="shrink-0 text-muted tabular-nums">{meters(p.distance_m)}</span></li>
        ))}
      </ul>
    </div>
  )
}

function Score({ value, label }: { value: number | null; label: string }) {
  return (
    <div className="mt-4 flex items-end gap-3">
      <p className="font-head text-5xl leading-none font-extrabold tabular-nums">{value ?? tr("No data")}{value !== null && <span className="text-lg font-semibold text-muted">/100</span>}</p>
      <p className="pb-0.5 text-sm text-muted">{label}</p>
    </div>
  )
}

function GapDetails({ hex, vertical, radius, site, draftKhmer }: { hex: HexProps; vertical: Vertical; radius: Radius; site?: Site; draftKhmer: boolean }) {
  const { language } = useStore()
  const clinic = vertical === "clinic"
  const detail = useData(`${hex.hex_id}-${radius}`, () => getAnalysis(hex, radius))
  const explained = useData(site ? null : `${hex.hex_id}-${vertical}`, () => getExplanation(hex.hex_id, vertical))
  /* The map file already holds the 1 km numbers, so they show at once and also without the server. */
  const fromMap: Partial<GapMetrics> = radius === 1000 ? { gap_score: gapScore(hex, vertical), newly_reached: hex[`newly_reached_${vertical}`], facility_count: hex[`${vertical}_count_1km`] } : {}
  const m: Partial<GapMetrics> = detail.data?.[vertical] ?? fromMap
  const wait = detail.loading ? "..." : tr("No data")
  const show = (n: number | undefined) => (n === undefined ? wait : count(n))
  const khmer = language === "km" && !!site
  const reasons = site ? (khmer ? site.explanation_km : site.explanation_en) : explained.data?.text
  return (
    <>
      {m.gap_score === undefined ? <p className="mt-4 text-sm text-muted">{wait}</p> : <Score value={m.gap_score} label={clinic ? tr("Healthcare gap score") : tr("Education gap score")} />}
      {reasons && (
        <div className="mt-4 rounded-lg bg-panel p-4">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold">{site ? tr("Why this is number {0}", site.rank) : tr("What the numbers say")}{site && <Status status={site.status} />}</h3>
          <ul className="mt-2 grid gap-2 text-sm" lang={khmer ? "km" : "en"}>{reasons.map((t) => <li key={t}>{t}</li>)}</ul>
          {site && radius !== 1000 && <p className="mt-2 text-xs font-medium text-muted">{tr("The Top 5 is made with 1 km. The score and numbers around this box use {0}.", radiusName(radius))}</p>}
          {khmer && draftKhmer && <p className="mt-2 text-xs text-muted">{tr("Draft translation")}</p>}
        </div>
      )}
      <dl className="mt-4">
        <Row label={clinic ? tr("People a new clinic would newly reach") : tr("Children a new school would newly reach")} value={show(m.newly_reached)} />
        <Row label={clinic ? tr("People living within {0}", radiusName(radius)) : tr("Children living within {0}", radiusName(radius))} value={show(m.people_within)} />
        <Row label={clinic ? tr("Health places within {0}", radiusName(radius)) : tr("Schools within {0}", radiusName(radius))} value={show(m.facility_count)} />
        <Row label={clinic ? tr("Nearest health place") : tr("Nearest school")} value={meters(hex[`nearest_${vertical}_km`] * 1000)} />
        <Row label={tr("2011 land tax value (not a market price)")} value={tr({ low: "Low", mid: "Middle", high: "High", "no data": "No data" }[hex.land_price_band])} />
      </dl>
      {detail.error && <LoadError message={detail.error.message} onRetry={detail.reload} />}
      {m.nearest && <Nearest title={clinic ? tr("Closest health places") : tr("Closest schools")} places={m.nearest} />}
    </>
  )
}

function BusinessDetails({ hex, layer, type, radius }: { hex: HexProps; layer: LayerId; type?: PlaceType; radius: Radius }) {
  const hasScore = type?.has_score ?? true
  const { data, error, loading, reload } = useData<BusinessDetail>(`${hex.hex_id}-${layer}-${radius}`, () => getBusiness(hex.hex_id, layer, radius))
  if (loading) return <p role="status" className="mt-4 text-sm text-muted">{tr("Loading")}...</p>
  if (error || !data) return <div className="mt-4"><LoadError message={error?.message ?? "No data"} onRetry={reload} /></div>
  return (
    <>
      {hasScore ? <Score value={data.room_score} label={tr("Room to compete")} /> : <p className="mt-4 text-sm text-muted">{noScore(type)}</p>}
      {hasScore && data.room_score === null && <p className="mt-2 text-sm text-muted">{tr("Fewer than 1,000 people live this close, so there is no score.")}</p>}
      <dl className="mt-4">
        <Row label={hasScore ? tr("Direct competitors within {0}", radiusName(radius)) : tr("Places within {0}", radiusName(radius))} value={count(data.competitors)} />
        <Row label={tr("People living within {0}", radiusName(radius))} value={count(data.people_within)} />
        {hasScore && <Row label={tr("Residents per shop, counting yours")} value={data.residents_per_shop === null ? tr("No data") : count(data.residents_per_shop)} />}
      </dl>
      <Nearest title={hasScore ? tr("Closest competitors") : tr("Closest places")} places={data.nearest} />
      <p className="mt-3 text-xs text-muted">{hasScore ? tr("Relative to other areas, not a chance of success. The real number of competitors can be higher.") : tr("Some places are missing from the open data, so the real number can be higher.")}</p>
    </>
  )
}

export function AreaPanel({ hex, sangkat, layer, type, radius, onRadius, site, draftKhmer, onClose }: {
  hex: HexProps; sangkat?: Sangkat; layer: LayerId; type?: PlaceType; radius: Radius; onRadius: (r: Radius) => void; site?: Site; draftKhmer: boolean; onClose: () => void
}) {
  const { language } = useStore()
  return (
    <section className={`${card} p-5`} aria-labelledby="area">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-xs font-semibold text-muted">{tr("Area analysis")}</p><h2 id="area" className="truncate text-xl font-bold">{sangkatName(sangkat, language)}</h2><p className="text-sm text-muted">{sangkat?.khan}</p></div>
        <button type="button" onClick={onClose} className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-link hover:bg-panel">{tr("Back")}</button>
      </div>
      <Choice className="mt-3" label={tr("Radius")} hideLabel value={radius} onChange={onRadius} options={([500, 1000, 2000] as const).map((r) => ({ value: r, label: radiusName(r) }))} />
      {isGap(layer) ? <GapDetails hex={hex} vertical={layer} radius={radius} site={site} draftKhmer={draftKhmer} /> : <BusinessDetails hex={hex} layer={layer} type={type} radius={radius} />}
      <p className="mt-3 text-xs text-muted">{tr("Measured in a straight line from the centre of the hexagon. The map colors and the Top 5 use 1 km.")} <Link href="/methodology" className={link}>{tr("Sources and limits")}</Link></p>
    </section>
  )
}

/* ---------- Every kind of place around the area ---------- */
export function AroundPanel({ state, shown, onShow, radius, limited }: { state: { data?: AroundGroup[]; error?: { message: string }; loading: boolean; reload: () => void }; shown: string[]; onShow: (type: string) => void; radius: Radius; limited: boolean }) {
  const { language } = useStore()
  const groups = state.data?.map((g) => ({ ...g, types: g.types.filter((t) => t.count > 0) })).filter((g) => g.types.length)
  const total = groups?.flatMap((g) => g.types).reduce((sum, t) => sum + t.count, 0) ?? 0
  return (
    <section className={`${card} p-5`} aria-labelledby="around">
      <h2 id="around" className="text-lg font-bold">{tr("What is around here")}</h2>
      {state.loading ? <p role="status" className="mt-2 text-sm text-muted">{tr("Loading")}...</p>
        : state.error ? <div className="mt-2"><LoadError message={state.error.message} onRetry={state.reload} /></div>
        : (
          <>
            <p className="mt-1 text-sm text-muted">{total ? tr("{0} places from open data within {1}. Choose a type to see it on the map.", count(total), radiusName(radius)) : tr("The open data has no places within {0}.", radiusName(radius))}</p>
            {groups?.map((g) => (
              <div key={g.id} className="mt-4">
                <h3 className="text-xs font-semibold text-muted">{nameOf(g, language)}</h3>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {g.types.map((t) => {
                    const on = shown.includes(t.id)
                    return <li key={t.id}><button type="button" aria-pressed={on} onClick={() => onShow(t.id)} className={`flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm transition-colors ${on ? "border-blue bg-blue text-sky on-navy" : "border-line hover:bg-panel"}`}>{nameOf(t, language)}<span className="font-semibold tabular-nums">{count(t.count)}</span></button></li>
                  })}
                </ul>
              </div>
            ))}
            {limited && <p className="mt-3 text-xs font-medium">{tr("The map shows the {0} closest.", count(PIN_LIMIT))}</p>}
            {total > 0 && <p className="mt-3 text-xs text-muted">{tr("Some places are missing, closed or moved. The scores use the data frozen on 23 December, so their counts can be different.")}</p>}
          </>
        )}
    </section>
  )
}

/* ---------- Layers from Open Development Cambodia ---------- */
export function OpenDataPanel({ info, shown, onToggle, error, area, radius }: {
  info: { city: OpenCity; layers: OpenLayer[] }; shown: string[]; onToggle: (id: string) => void; error?: { message: string }
  area: { data?: OpenArea; error?: { message: string }; loading: boolean; reload: () => void } | null; radius: Radius
}) {
  const { language } = useStore()
  const a = area?.data
  const within = radiusName(radius)
  return (
    <section className={`${card} p-5`} aria-labelledby="open-data">
      <h2 id="open-data" className="text-lg font-bold">{tr("Data from Open Development Cambodia")}</h2>
      <p className="mt-1 text-sm text-muted">{tr("Switch a layer on to see it on the map. It never changes a score.")}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {info.layers.map((l) => {
          const on = shown.includes(l.id)
          return <li key={l.id}><button type="button" aria-pressed={on} title={`${tr(l.about)} ${tr(l.limit)}`} onClick={() => onToggle(l.id)} className={`flex min-h-9 items-center gap-2 rounded-md border px-2.5 text-left text-sm transition-colors ${on ? "border-ink bg-panel font-semibold" : "border-line hover:bg-panel"}`}><span aria-hidden="true" className={`dr-open-key dr-open-${l.id}`} />{nameOf(l, language)}</button></li>
        })}
      </ul>
      {error && <p role="alert" className="mt-2 text-sm">{tr(error.message)}</p>}
      {shown.length > 0 && <ul className="mt-3 grid gap-1 text-xs text-muted">{info.layers.filter((l) => shown.includes(l.id)).map((l) => <li key={l.id}><span className="font-semibold">{nameOf(l, language)} ({l.year.replace("to", "–").replaceAll(" ", "")}):</span> {tr(l.limit)}</li>)}</ul>}
      {area && (area.loading ? <p role="status" className="mt-3 text-sm text-muted">{tr("Loading")}...</p> : area.error || !a ? <div className="mt-3"><LoadError message={area.error?.message ?? "No data"} onRetry={area.reload} /></div> : (
        <dl className="mt-4">
          <Row label={tr("Public schools within {0}", within)} value={a.public_schools ? tr("{0} ({1} pupils)", count(a.public_schools), count(a.public_pupils)) : "0"} />
          {a.primary_pupils_per_class !== null && <Row label={tr("Pupils per class in public primary schools (city: {0})", info.city.primary_pupils_per_class)} value={a.primary_pupils_per_class} />}
          {a.schools_in_2013_flood_area > 0 && <Row label={tr("Public schools inside the 2013 flood area")} value={count(a.schools_in_2013_flood_area)} />}
          <Row label={tr("Health places with NSSF insurance within {0}", within)} value={count(a.insured_health)} />
          <Row label={tr("Nearest one with NSSF insurance")} value={meters(a.nearest_insured_health_m)} />
          <Row label={tr("City bus lines within {0}", within)} value={a.bus_lines.length ? a.bus_lines.map((n) => n.replace("Line ", "")).join(", ") : tr("None")} />
          <Row label={tr("Part of this hexagon with piped water in 2017")} value={`${a.piped_water_2017_pct}%`} />
        </dl>
      ))}
    </section>
  )
}

/* ---------- Listings: always its own panel, never part of a score ---------- */
export type Scope = "hex" | "sangkat"
export function useAreaListings(hex: HexProps | null, scope: Scope) {
  const id = hex && (scope === "hex" ? hex.hex_id : hex.sangkat_id)
  return useData<Listing[]>(id, () => getListings(scope === "hex" ? { h3_id: id ?? "" } : { sangkat_id: id ?? "" }))
}
export function ListingsPanel({ state, scope, onScope, sangkat }: { state: ReturnType<typeof useAreaListings>; scope: Scope; onScope: (s: Scope) => void; sangkat?: Sangkat }) {
  const { language } = useStore()
  const [deal, setDeal] = useState<"all" | "rent" | "sale">("all")
  const shown = state.data?.filter((l) => deal === "all" || l.transaction_type === deal)
  return (
    <section className={`${card} p-5`} aria-labelledby="listings">
      <h2 id="listings" className="text-lg font-bold">{tr("Places for rent or sale here")}</h2>
      <p className="mt-1 text-xs text-muted">{tr("Separate from the scores. A high score doesn't mean a place is available, and listings never change a score.")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Choice label={tr("Search area")} hideLabel value={scope} onChange={onScope} options={[{ value: "hex", label: tr("This hexagon") }, { value: "sangkat", label: sangkatName(sangkat, language) }]} />
        <Choice label={tr("Rent or sale")} hideLabel value={deal} onChange={setDeal} options={[{ value: "all", label: tr("All") }, { value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
      </div>
      <div className="mt-3" aria-live="polite">
        {state.loading ? <p className="text-sm text-muted">{tr("Loading")}...</p>
          : state.error ? <LoadError message={state.error.message} onRetry={state.reload} />
          : shown?.length ? <ul className="grid gap-2">{shown.map((l) => <ListingCard key={l.id} listing={l} sangkat={sangkat} />)}</ul>
          : <p className="rounded-lg border border-dashed border-line px-4 py-3 text-sm text-muted">{tr("No matching active listings in Domroy.")}</p>}
      </div>
    </section>
  )
}
