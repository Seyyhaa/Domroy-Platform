"use client"

import dynamic from "next/dynamic"
import { useMemo, useState } from "react"
import { LuArrowLeft } from "react-icons/lu"
import { ListingCard, ListingSource, LoadError } from "@/components/app/listing"
import { Empty, Page, Panel } from "@/components/app/parts"
import { Button, LinkButton } from "@/components/ui/button"
import { Choice, Input, Select } from "@/components/ui/form"
import { getListing, getListings, getSangkats, propertyTypes, useData, type PropertyType } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, day, listingPrice, listingTitle, propertyName, sangkatName } from "@/lib/labels"
import { useStore } from "@/lib/store"

const PinMap = dynamic(() => import("@/components/app/pin-map"), { ssr: false, loading: () => <div className="skeleton size-full" /> })
type Change = { target: { value: string } }
const blank = { sangkat: "", type: "" as PropertyType | "", max: "" }

export function Marketplace() {
  const { language } = useStore()
  const [deal, setDeal] = useState<"rent" | "sale">("rent")
  const [f, setF] = useState(blank)
  const sangkats = useData("sangkats", getSangkats)
  const names = useMemo(() => new Map(sangkats.data?.map((s) => [s.sangkat_id, s])), [sangkats.data])
  const max = Number(f.max) > 0 ? f.max : ""
  const { data, error, loading, reload } = useData(JSON.stringify([deal, f.sangkat, f.type, max]), () => getListings({ transaction_type: deal, sangkat_id: f.sangkat, property_type: f.type || undefined, max_price: max }))
  return (
    <Page sample={false} title={tr("Marketplace")} text={tr("Places for rent or sale in Phnom Penh. Listings never change an area's score.")} action={<LinkButton href="/my-properties/new">{tr("Add property")}</LinkButton>}>
      <Panel>
        <Choice label={tr("Rent or sale")} hideLabel value={deal} onChange={(v) => { setDeal(v); setF({ ...f, max: "" }) }} options={[{ value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Select label={tr("Sangkat")} value={f.sangkat} onChange={(e: Change) => setF({ ...f, sangkat: e.target.value })}><option value="">{tr("All areas")}</option>{sangkats.data?.map((s) => <option key={s.sangkat_id} value={s.sangkat_id}>{sangkatName(s, language)}, {s.khan}</option>)}</Select>
          <Select label={tr("Type")} value={f.type} onChange={(e: Change) => setF({ ...f, type: e.target.value as PropertyType | "" })}><option value="">{tr("All types")}</option>{propertyTypes.map((t) => <option key={t} value={t}>{propertyName(t)}</option>)}</Select>
          <Input label={deal === "rent" ? tr("Highest rent ($)") : tr("Highest price ($)")} type="number" min="0" inputMode="numeric" value={f.max} onChange={(e: Change) => setF({ ...f, max: e.target.value })} />
        </div>
      </Panel>
      <div className="mt-6" aria-live="polite">
        {loading ? <div className="skeleton h-40" role="status" aria-label={tr("Loading")} />
          : error ? <LoadError message={error.message} onRetry={reload} />
          : data?.length ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.map((l) => <ListingCard key={l.id} listing={l} sangkat={names.get(l.sangkat_id)} />)}</ul>
          : <Empty title={tr("No matching active listings in Domroy.")} text={tr("Try a higher price, another area or fewer filters.")} action={<Button variant="outline" onClick={() => setF(blank)}>{tr("Clear filters")}</Button>} />}
      </div>
    </Page>
  )
}

export function PropertyDetail({ id }: { id: string }) {
  const { language } = useStore()
  const sangkats = useData("sangkats", getSangkats)
  const { data: l, error, reload } = useData(id, () => getListing(id))
  if (error) {
    return <Page sample={false} title={tr("Marketplace")}>{error.status === 404 ? <Empty title={tr("This listing isn't here")} text={tr("It may have been removed by its owner.")} action={<LinkButton href="/marketplace">{tr("Browse properties")}</LinkButton>} /> : <LoadError message={error.message} onRetry={reload} />}</Page>
  }
  if (!l) return <Page sample={false} title={tr("Marketplace")}><div className="skeleton h-96" role="status" aria-label={tr("Loading")} /></Page>
  const sangkat = sangkats.data?.find((s) => s.sangkat_id === l.sangkat_id)
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <LinkButton variant="ghost" className="mb-4 -ml-4" href="/marketplace"><LuArrowLeft className="size-4" />{tr("Marketplace")}</LinkButton>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          <ListingSource listing={l} />
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em]">{listingTitle(l)}</h1>
          <p className="mt-1 text-muted">{sangkatName(sangkat, language)}{sangkat && `, ${sangkat.khan}`}</p>
          <div className="isolate mt-6 h-96 overflow-hidden rounded-lg border border-line"><PinMap pin={l} /></div>
        </div>
        <div className="grid gap-4">
          <Panel>
            <p className="font-head text-3xl font-bold">{listingPrice(l)}</p>
            <dl className="mt-4 grid gap-2 text-[15px]">
              {[[tr("Type"), propertyName(l.property_type)], [tr("Size"), `${count(l.size_m2)} m²`], [tr("Status"), l.status === "active" ? tr("Active") : tr("Inactive")], [tr("Last updated"), day(l.updated_at)], [tr("Contact"), l.is_demo ? tr("Example only, no contact") : l.contact]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line pt-2"><dt className="text-muted">{k}</dt><dd className="min-w-0 text-right font-medium break-words">{v}</dd></div>)}
            </dl>
            {l.is_demo && <p className="mt-4 text-sm text-muted">{tr("This is an invented example. No real property, owner or price.")}</p>}
          </Panel>
          <Panel title={tr("About this area")}>
            <p className="text-sm text-muted">{tr("See residents, clinics, schools and competitors nearby. The scores don't say anything about this property.")}</p>
            <LinkButton variant="outline" className="mt-4 w-full" href={`/explore?hex=${l.h3_id}`}>{tr("Open the area analysis")}</LinkButton>
          </Panel>
        </div>
      </div>
    </div>
  )
}
