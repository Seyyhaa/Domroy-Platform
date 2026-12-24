"use client"

import Link from "next/link"
import { useMemo, useState, type ReactNode } from "react"
import { LuX } from "react-icons/lu"
import { LoadError } from "@/components/app/listing"
import { Empty, Page, Panel, textLink } from "@/components/app/parts"
import { Select } from "@/components/ui/form"
import { getBusiness, getHexes, getPlaceTypes, getSangkats, useData, type BusinessDetail, type HexProps, type Sangkat } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, nameOf, sangkatName } from "@/lib/labels"
import { update, useStore } from "@/lib/store"

const MOST = 5
type Change = { target: { value: string } }

/** The hexagon closest to the middle of a Sangkat. Small Sangkats have no hexagon of their own. */
function middleHex(s: Sangkat, hexes: HexProps[]) {
  const squeeze = Math.cos((s.label_lat * Math.PI) / 180)
  const away = (h: HexProps) => Math.hypot(h.lat - s.label_lat, (h.lon - s.label_lon) * squeeze)
  return hexes.reduce((best, h) => (away(h) < away(best) ? h : best))
}

export function Compare() {
  const { compareSangkats, language } = useStore()
  const [type, setType] = useState("coffee_shop")
  const sangkats = useData("sangkats", getSangkats)
  const hexes = useData("hexes", getHexes)
  const types = useData("place-types", getPlaceTypes)

  const chosen = useMemo(() => {
    const all = hexes.data?.features.map((f) => f.properties)
    if (!all) return []
    return compareSangkats.flatMap((id) => {
      const sangkat = sangkats.data?.find((s) => s.sangkat_id === id)
      return sangkat ? [{ sangkat, hex: middleHex(sangkat, all) }] : []
    })
  }, [compareSangkats, sangkats.data, hexes.data])
  const shops = useData(chosen.length ? `${type}-${chosen.map((c) => c.hex.hex_id).join()}` : null, () => Promise.all(chosen.map((c) => getBusiness(c.hex.hex_id, type, 1000))))

  const failed = [sangkats, hexes].find((d) => d.error)
  const scored = types.data?.place_types.filter((t) => t.has_score)
  const number = (n: number | null | undefined) => (n === null || n === undefined ? tr("No data") : count(n))
  const shop = (i: number, value: (d: BusinessDetail) => number | null) => {
    const d = shops.data?.[i]
    return d ? number(value(d)) : shops.loading ? "..." : tr("No data")
  }
  const wholeSangkat: [string, (s: Sangkat) => ReactNode][] = [
    [tr("People living there"), (s) => number(s.population)],
    [tr("Size (km²)"), (s) => s.area_km2],
    [tr("Health places"), (s) => number(s.clinic_count)],
    [tr("Education places"), (s) => number(s.school_count)],
  ]
  const aroundMiddle: [string, (i: number) => ReactNode][] = [
    [tr("People living within {0}", tr("1 km")), (i) => shop(i, (d) => d.people_within)],
    [tr("Direct competitors within {0}", tr("1 km")), (i) => shop(i, (d) => d.competitors)],
    [tr("Residents per shop, counting yours"), (i) => shop(i, (d) => d.residents_per_shop)],
    [tr("Room to compete (0 to 100)"), (i) => shop(i, (d) => d.room_score)],
  ]
  const group = (title: string) => <tr className="border-t border-line bg-panel"><th scope="colgroup" colSpan={chosen.length + 1} className="px-4 py-2.5 text-left text-sm font-bold">{title}</th></tr>
  const row = (label: string, cells: ReactNode[]) => (
    <tr key={label} className="border-t border-line">
      <th scope="row" className="sticky left-0 max-w-36 bg-bg p-4 text-left font-normal text-muted sm:max-w-none">{label}</th>
      {cells.map((cell, i) => <td key={chosen[i].sangkat.sangkat_id} className="p-4 font-semibold tabular-nums">{cell}</td>)}
    </tr>
  )

  return (
    <Page title={tr("Compare areas")} text={tr("Put up to 5 Sangkats side by side. Every number comes from open data.")}>
      <Panel>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={tr("Add a Sangkat")} value="" disabled={!sangkats.data || compareSangkats.length >= MOST} hint={compareSangkats.length >= MOST ? tr("You can compare up to 5 areas. Remove one first.") : undefined} onChange={(e: Change) => update({ compareSangkats: [...compareSangkats, e.target.value] })}>
            <option value="" disabled>{tr("Choose an area")}</option>
            {sangkats.data?.filter((s) => !compareSangkats.includes(s.sangkat_id)).map((s) => <option key={s.sangkat_id} value={s.sangkat_id}>{sangkatName(s, language)}, {s.khan}</option>)}
          </Select>
          <Select label={tr("Business type")} value={type} disabled={!scored} onChange={(e: Change) => setType(e.target.value)}>
            {scored ? scored.map((t) => <option key={t.id} value={t.id}>{nameOf(t, language)}</option>) : <option value={type}>{tr("Coffee shop")}</option>}
          </Select>
        </div>
        <ul className="mt-4 flex flex-wrap gap-2 empty:hidden" aria-label={tr("Areas to compare")}>
          {chosen.map(({ sangkat: s }) => (
            <li key={s.sangkat_id}>
              <button type="button" aria-label={tr("Remove {0}", sangkatName(s, language))} onClick={() => update({ compareSangkats: compareSangkats.filter((id) => id !== s.sangkat_id) })} className="flex min-h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-sm font-semibold transition-colors hover:border-link">
                {sangkatName(s, language)}<LuX className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="mt-6 grid gap-4">
        {failed?.error ? <LoadError message={failed.error.message} onRetry={failed.reload} />
          : !sangkats.data || !hexes.data ? <div className="skeleton h-96" role="status" aria-label={tr("Loading")} />
          : chosen.length < 2 ? <Empty title={tr("Choose at least 2 areas")} text={tr("Select areas above to see them side by side.")} />
          : (
            <>
              {shops.error && <LoadError message={shops.error.message} onRetry={shops.reload} />}
              <div className="overflow-x-auto rounded-lg border border-line bg-bg">
                <table className="w-full min-w-max border-collapse text-[15px]">
                  <thead>
                    <tr>
                      <th scope="col" className="sticky left-0 bg-bg p-4 text-left font-medium">{tr("Measure")}</th>
                      {chosen.map(({ sangkat: s, hex }) => <th key={s.sangkat_id} scope="col" className="p-4 text-left"><Link href={`/explore?layer=${type}&hex=${hex.hex_id}`} className={textLink}>{sangkatName(s, language)}</Link><span className="block text-sm font-normal text-muted">{s.khan}</span></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {group(tr("Whole Sangkat"))}
                    {wholeSangkat.map(([label, value]) => row(label, chosen.map((c) => value(c.sangkat))))}
                    {group(tr("Around the middle of the Sangkat"))}
                    {aroundMiddle.map(([label, value]) => row(label, chosen.map((_, i) => value(i))))}
                  </tbody>
                </table>
              </div>
              <p className="max-w-[80ch] text-sm text-muted">{tr("The last four rows are measured from the hexagon closest to the middle, in a straight line. A large Sangkat can differ a lot from one side to the other. The score is relative to other areas, not a chance of success.")} <Link href="/methodology" className={textLink}>{tr("Sources and limits")}</Link></p>
            </>
          )}
      </div>
    </Page>
  )
}
