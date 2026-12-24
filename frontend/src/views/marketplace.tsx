"use client"

import dynamic from "next/dynamic"
import { useMemo, useState } from "react"
import { LuArrowLeft, LuCheck, LuFolderPlus, LuHeart, LuInfo } from "react-icons/lu"
import { LoadError } from "@/components/app/load-error"
import { AddToProject, Empty, ListingCard, ListingPicture, Page, Panel } from "@/components/app/parts"
import { Button, LinkButton } from "@/components/ui/button"
import { Check, Choice, Input, Select, Textarea } from "@/components/ui/form"
import { ApiError, getContact, getListing, getListings, getMyListings, getSangkats, propertyTypes, useData, type Deal, type Listing } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, day, listingPrice, listingTitle, nameOf, propertyName, sangkatName } from "@/lib/labels"
import { useGo } from "@/lib/routes"
import { useSession } from "@/lib/session"
import { selectPlace, toggleSavedProperty, update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { hexAt, placeAt, useCity } from "@/workspace/data"

const PinMap = dynamic(() => import("@/components/app/pin-map"), { ssr: false, loading: () => <div className="skeleton size-full" /> })
type Change = { target: { value: string } }
const blank = { q: "", area: "", type: "", max: "", noDemo: false, saved: false, sort: "new" }

export function Marketplace() {
  const state = useStore()
  const [deal, setDeal] = useState<Deal>("rent")
  const [f, setF] = useState(blank)
  const set = (change: Partial<typeof blank>) => setF({ ...f, ...change })
  const sangkats = useData("sangkats", getSangkats)
  const listings = useData(`listings-${deal}`, () => getListings({ transaction_type: deal }))
  const areaOf = (l: Listing) => sangkats.data?.find((x) => x.sangkat_id === l.sangkat_id)
  const words = (l: Listing) => [listingTitle(l), propertyName(l.property_type), l.description, ...l.features, areaOf(l)?.name, areaOf(l)?.name_km].join(" ").toLowerCase()
  const shown = (listings.data ?? []).filter((l) => (!f.area || l.sangkat_id === f.area) && (!f.type || l.property_type === f.type) && (!(Number(f.max) > 0) || l.price_usd <= Number(f.max)) && (!f.noDemo || !l.is_demo) && (!f.saved || state.savedProperties.includes(l.id)) && words(l).includes(f.q.trim().toLowerCase()))
  if (f.sort === "low") shown.sort((a, b) => a.price_usd - b.price_usd)
  if (f.sort === "high") shown.sort((a, b) => b.price_usd - a.price_usd)
  if (f.sort === "size") shown.sort((a, b) => b.size_m2 - a.size_m2)
  return (
    <Page title={tr("Marketplace")} text={tr("Find a property, then check its location before you visit.")} action={<LinkButton href="/my-properties/new">{tr("Add property")}</LinkButton>}>
      <Panel>
        <Choice label={tr("Rent or sale")} hideLabel value={deal} onChange={(v) => { setDeal(v); set({ max: "" }) }} options={[{ value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Input className="col-span-2 lg:col-span-1" label={tr("Search")} type="search" placeholder={tr("Parking, lift")} value={f.q} onChange={(e: Change) => set({ q: e.target.value })} />
          <Select label={tr("Area")} value={f.area} onChange={(e: Change) => set({ area: e.target.value })}><option value="">{tr("All areas")}</option>{sangkats.data?.map((x) => <option key={x.sangkat_id} value={x.sangkat_id}>{sangkatName(x, state.language)}</option>)}</Select>
          <Select label={tr("Type")} value={f.type} onChange={(e: Change) => set({ type: e.target.value })}><option value="">{tr("All types")}</option>{propertyTypes.map((x) => <option key={x} value={x}>{propertyName(x)}</option>)}</Select>
          <Input label={deal === "rent" ? tr("Highest rent ($)") : tr("Highest price ($)")} type="number" min="0" inputMode="numeric" placeholder={deal === "rent" ? "1500" : "300000"} value={f.max} onChange={(e: Change) => set({ max: e.target.value })} />
          <Select label={tr("Sort by")} value={f.sort} onChange={(e: Change) => set({ sort: e.target.value })}><option value="new">{tr("Newest")}</option><option value="low">{tr("Lowest price")}</option><option value="high">{tr("Highest price")}</option><option value="size">{tr("Largest")}</option></Select>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-8"><Check label={tr("Hide demo data")} checked={f.noDemo} onChange={(noDemo) => set({ noDemo })} /><Check label={tr("Saved only")} checked={f.saved} onChange={(saved) => set({ saved })} /></div>
      </Panel>
      <p aria-live="polite" className="my-4 text-muted">{deal === "rent" ? tr("Properties for rent: {0}", shown.length) : tr("Properties for sale: {0}", shown.length)}</p>
      {listings.loading ? <div className="skeleton h-80" role="status" aria-label={tr("Loading")} />
        : listings.error ? <LoadError message={listings.error.message} onRetry={listings.reload} />
        : shown.length ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((l) => <ListingCard key={l.id} listing={l} />)}</ul>
        : <Empty title={tr("No properties match")} text={tr("Try a higher price, another area or fewer filters.")} action={<Button variant="outline" onClick={() => setF(blank)}>{tr("Clear filters")}</Button>} />}
    </Page>
  )
}

function FloorPlan({ listing }: { listing: Listing }) {
  return (
    <svg viewBox="0 0 400 260" className="aspect-[20/13] w-full bg-panel" role="img" aria-label={tr("Example floor plan, {0} square meters", listing.size_m2)}>
      <g className="fill-bg stroke-link" strokeWidth="5"><path d="M70 40h260v180H70z" /><path d="M250 40v80h80M250 150v70M70 150h70" className="fill-none" /></g>
      <path d="M170 220h50M250 122v26" className="stroke-bg" strokeWidth="7" />
      <g className="fill-ink text-[14px]" textAnchor="middle"><text x="160" y="104">{tr("Main space")}</text><text x="290" y="84">{tr("Storage")}</text><text x="290" y="186">{tr("Kitchen")}</text><text x="104" y="190">{tr("Office")}</text><text x="200" y="244" className="fill-muted">{tr("Example layout, {0} m²", listing.size_m2)}</text></g>
    </svg>
  )
}

/** The contact shows only after a click, so programs that copy whole pages don't get it. */
function ContactAgent({ listing }: { listing: Listing }) {
  const [shown, setShown] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const show = async () => {
    setBusy(true); setProblem(undefined)
    try { setShown(await getContact(listing.id)) }
    catch (e) { setProblem(e instanceof ApiError ? e.message : "Something went wrong. Please try again.") }
    setBusy(false)
  }
  if (shown === undefined) return (
    <div className="grid gap-3">
      <Button variant="outline" disabled={busy} onClick={() => void show()}>{tr("Show contact")}</Button>
      {problem && <p role="alert" className="text-sm">{tr(problem)}</p>}
    </div>
  )
  /* Owners write "name | phone or email", the way the form saves it. */
  const [agent, contact] = shown.includes(" | ") ? shown.split(" | ") : ["", shown]
  const email = contact.includes("@")
  return (
    <div className="grid gap-3">
      <p role="status" className="break-words">{agent && <span className="block font-medium">{agent}</span>}{contact}</p>
      {email && <Textarea label={tr("Message")} placeholder={tr("Is this still available? I'd like to visit this week.")} value={message} onChange={(e: Change) => setMessage(e.target.value)} />}
      <Button variant="outline" onClick={() => { window.location.href = email ? `mailto:${contact}?subject=${encodeURIComponent(listingTitle(listing))}&body=${encodeURIComponent(message)}` : `tel:${contact.replace(/[^+\d]/g, "")}` }}>{email ? tr("Write an email") : tr("Call")}</Button>
    </div>
  )
}

export function PropertyDetail({ id }: { id: string }) {
  const go = useGo()
  const state = useStore()
  const { category, savedProperties, language } = state
  const user = useSession()
  const city = useCity(category)
  const [view, setView] = useState(0)
  const [adding, setAdding] = useState(false)
  const { data: l, error, reload } = useData(id, () => getListing(id))
  const mine = useData(user ? `mine-${user.id}` : null, getMyListings).data?.some((x) => x.id === id)
  const others = useData("listings", () => getListings())
  const hex = useMemo(() => l && hexAt(city.hexes, [l.lat, l.lon]), [l, city.hexes])
  if (error && error.status !== 404) return <Page title={tr("Marketplace")}><LoadError message={error.message} onRetry={reload} /></Page>
  if (error) return <Page title={tr("Property not found")}><Empty title={tr("This listing isn't here")} text={tr("It may have been removed by its owner.")} action={<LinkButton href="/marketplace">{tr("Browse properties")}</LinkButton>} /></Page>
  if (!l) return <Page title={tr("Marketplace")}><div className="skeleton h-96" role="status" aria-label={tr("Loading")} /></Page>
  const sangkat = city.sangkatOf.get(l.sangkat_id)
  const score = hex ? city.scores.get(hex.hex_id) ?? null : null
  const saved = savedProperties.includes(l.id)
  const similar = (others.data ?? []).filter((x) => x.id !== l.id && x.transaction_type === l.transaction_type && (x.property_type === l.property_type || x.sangkat_id === l.sangkat_id)).slice(0, 3)
  const views = [...(l.photos.length ? l.photos.map((_, i) => tr("Photo {0}", i + 1)) : [tr("Example picture")]), ...(l.is_demo ? [tr("Floor plan")] : [])]
  const facts = [tr("Type: {0}", propertyName(l.property_type)), tr("Size: {0} m²", count(l.size_m2)), ...l.features]
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <LinkButton variant="ghost" className="mb-4 -ml-4" href="/marketplace"><LuArrowLeft className="size-4" />{tr("Marketplace")}</LinkButton>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-8">
          <div>
            <div className="overflow-hidden rounded-xl border border-line">
              {l.is_demo && view === views.length - 1 ? <FloorPlan listing={l} />
                // eslint-disable-next-line @next/next/no-img-element
                : l.photos.length ? <img src={l.photos[view]} alt={tr("{0}, photo {1}", listingTitle(l), view + 1)} className="aspect-[20/13] w-full object-cover" />
                : <ListingPicture listing={l} className="aspect-[20/13] w-full" />}
            </div>
            <div role="group" aria-label={tr("Gallery")} className="mt-2 flex flex-wrap gap-2">{views.map((v, i) => <button key={v} type="button" aria-pressed={view === i} onClick={() => setView(i)} className={cn("min-h-11 rounded-lg border px-4 text-[15px]", view === i ? "border-link font-medium" : "border-line text-muted")}>{v}</button>)}</div>
          </div>
          <div><h1 className="text-3xl font-bold tracking-[-0.02em]">{listingTitle(l)}</h1><p className="mt-1 text-muted">{tr("{0} in {1}, {2} m²", propertyName(l.property_type), sangkatName(sangkat, language), count(l.size_m2))}</p>{l.is_demo && <p className="mt-3 w-fit rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{tr("Demo data")}</p>}<p className="mt-4 max-w-[68ch] whitespace-pre-line">{l.is_demo ? tr("This is an invented example. No real property, owner or price.") : l.description}</p></div>
          <div><h2 className="text-xl font-bold">{tr("Features")}</h2><ul className="mt-3 grid gap-2 sm:grid-cols-2">{facts.map((x) => <li key={x} className="flex items-center gap-3"><LuCheck className="size-4 text-link" aria-hidden="true" />{tr(x)}</li>)}</ul></div>
          <div><h2 className="mb-3 text-xl font-bold">{tr("Location")}</h2><div className="isolate h-80 overflow-hidden rounded-xl border border-line"><PinMap pin={l} /></div></div>
        </div>
        <div className="grid gap-4 lg:sticky lg:top-20">
          <Panel>
            <p><span className="font-head text-3xl font-bold">{listingPrice(l)}</span></p>
            <p className="mt-2 flex items-center gap-2 text-[15px]"><LuInfo className="size-5 shrink-0 text-link" aria-hidden="true" /><span className="text-muted">{l.is_demo ? tr("Demo data") : tr("Posted by a user, not checked by Domroy")}, {tr("updated {0}", day(l.updated_at))}</span></p>
            <p className="mt-4 border-t border-line pt-4">{tr("Room to compete around here: {0}", city.type ? nameOf(city.type, language) : "")} <strong className="font-head text-xl">{score ?? tr("No data")}</strong></p>
            <Button className="mt-4 w-full" disabled={!hex} onClick={() => { if (!hex) return; const place = placeAt(hex, sangkat, 1000); selectPlace(place); update({ analyzed: { place, category } }); go("/analysis") }}>{tr("Analyze this location")}</Button>
            <div className="mt-2 grid grid-cols-2 gap-2"><Button variant="outline" aria-pressed={saved} onClick={() => toggleSavedProperty(l.id)}><LuHeart className={cn("size-5", saved && "fill-current")} />{saved ? tr("Saved") : tr("Save")}</Button><Button variant="outline" onClick={() => setAdding(true)}><LuFolderPlus className="size-5" />{tr("Project")}</Button></div>
          </Panel>
          <Panel title={mine ? tr("Your listing") : tr("Contact the agent")}>
            {mine ? <LinkButton variant="outline" href={`/my-properties/${l.id}/edit`}>{tr("Edit listing")}</LinkButton> : l.is_demo ? (
              <p className="text-sm text-muted">{tr("Example only, no contact")}</p>
            ) : <ContactAgent key={l.id} listing={l} />}
          </Panel>
        </div>
      </div>
      {!!similar.length && <section className="mt-12"><h2 className="mb-4 text-xl font-bold">{tr("Similar properties")}</h2><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{similar.map((x) => <ListingCard key={x.id} listing={x} />)}</ul></section>}
      {adding && <AddToProject item={{ kind: "property", id: l.id }} onClose={() => setAdding(false)} />}
    </div>
  )
}
