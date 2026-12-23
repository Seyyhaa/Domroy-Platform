"use client"

import { tr } from "@/lib/i18n"
import { useState } from "react"
import { LuArrowLeft, LuBadgeCheck, LuCheck, LuFolderPlus, LuHeart } from "react-icons/lu"
import { AddToProject, Empty, ListingCard, ListingPicture, Page, Panel } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { Check, Choice, Input, Select, Textarea } from "@/components/ui/form"
import { SampleTag } from "@/components/ui/sample-tag"
import { useToast } from "@/components/ui/toast"
import { analyze, areaById, areas, categoryById, listingText, pointPlace, priceOf, propertyTypes, type Listing } from "@/data/engine"
import { useGo } from "@/lib/routes"
import { allListings, placeName, selectPlace, today, toggleSavedProperty, update, useStore } from "@/lib/store"
import { config } from "@/lib/config"
import { pushSaved, sendInquiry } from "@/lib/sync"
import { cn } from "@/lib/utils"

type Change = { target: { value: string } }
const blank = { q: "", area: "", type: "", max: "", verified: false, saved: false, sort: "new" }

export function Marketplace() {
  const state = useStore()
  const [deal, setDeal] = useState<"rent" | "sale">("rent")
  const [f, setF] = useState(blank)
  const set = (change: Partial<typeof blank>) => setF({ ...f, ...change })
  const shown = allListings(state).filter((l) => l.status !== "Draft" && l.deal === deal && (!f.area || l.areaId === f.area) && (!f.type || l.type === f.type) && (!Number(f.max) || l.price <= Number(f.max)) && (!f.verified || l.verified) && (!f.saved || state.savedProperties.includes(l.id)) && [l.title, l.type, ...l.features].flatMap((x) => [x, tr(x)]).join(" ").toLowerCase().includes(f.q.trim().toLowerCase()))
  if (f.sort === "low") shown.sort((a, b) => a.price - b.price)
  if (f.sort === "high") shown.sort((a, b) => b.price - a.price)
  if (f.sort === "size") shown.sort((a, b) => b.size - a.size)
  return (
    <Page title={tr("Marketplace")} text={tr("Find a property, then check its location before you visit.")} action={<LinkButton href="/my-properties/new">{tr("Add property")}</LinkButton>}>
      <Panel>
        <Choice label={tr("Rent or sale")} hideLabel value={deal} onChange={(v) => { setDeal(v); set({ max: "" }) }} options={[{ value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Input className="col-span-2 lg:col-span-1" label={tr("Search")} type="search" placeholder={tr("Parking, lift")} value={f.q} onChange={(e: Change) => set({ q: e.target.value })} />
          <Select label={tr("Area")} value={f.area} onChange={(e: Change) => set({ area: e.target.value })}><option value="">{tr("All areas")}</option>{areas.map((a) => <option key={a.id} value={a.id}>{placeName(a, state.language)}</option>)}</Select>
          <Select label={tr("Type")} value={f.type} onChange={(e: Change) => set({ type: e.target.value })}><option value="">{tr("All types")}</option>{propertyTypes.map((x) => <option key={x} value={x}>{tr(x)}</option>)}</Select>
          <Input label={deal === "rent" ? tr("Highest rent ($)") : tr("Highest price ($)")} type="number" min="0" inputMode="numeric" placeholder={deal === "rent" ? "1500" : "300000"} value={f.max} onChange={(e: Change) => set({ max: e.target.value })} />
          <Select label={tr("Sort by")} value={f.sort} onChange={(e: Change) => set({ sort: e.target.value })}><option value="new">{tr("Newest")}</option><option value="low">{tr("Lowest price")}</option><option value="high">{tr("Highest price")}</option><option value="size">{tr("Largest")}</option></Select>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-8"><Check label={tr("Verified only")} checked={f.verified} onChange={(verified) => set({ verified })} /><Check label={tr("Saved only")} checked={f.saved} onChange={(saved) => set({ saved })} /></div>
      </Panel>
      <p aria-live="polite" className="my-4 text-muted">{deal === "rent" ? tr("Properties for rent: {0}", shown.length) : tr("Properties for sale: {0}", shown.length)}</p>
      {shown.length ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((l) => <ListingCard key={l.id} listing={l} />)}</ul>
        : <Empty title={tr("No properties match")} text={tr("Try a higher price, another area or fewer filters.")} action={<Button variant="outline" onClick={() => setF(blank)}>{tr("Clear filters")}</Button>} />}
    </Page>
  )
}

function FloorPlan({ listing }: { listing: Listing }) {
  return (
    <svg viewBox="0 0 400 260" className="aspect-[20/13] w-full bg-panel" role="img" aria-label={tr("Example floor plan, {0} square meters", listing.size)}>
      <g className="fill-bg stroke-link" strokeWidth="5"><path d="M70 40h260v180H70z" /><path d="M250 40v80h80M250 150v70M70 150h70" className="fill-none" /></g>
      <path d="M170 220h50M250 122v26" className="stroke-bg" strokeWidth="7" />
      <g className="fill-ink text-[14px]" textAnchor="middle"><text x="160" y="104">{tr("Main space")}</text><text x="290" y="84">{tr("Storage")}</text><text x="290" y="186">{tr("Kitchen")}</text><text x="104" y="190">{tr("Office")}</text><text x="200" y="244" className="fill-muted">{tr("Example layout, {0} m²", listing.size)}</text></g>
    </svg>
  )
}

export function PropertyDetail({ id }: { id: string }) {
  const go = useGo()
  const state = useStore()
  const { category, savedProperties, enquiries, language } = state
  const toast = useToast()
  const [view, setView] = useState(0)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const all = allListings(state)
  const l = all.find((x) => x.id === id)
  if (!l) return <Page title={tr("Property not found")} sample={false}><Empty title={tr("This listing isn't here")} text={tr("It may have been removed by its owner.")} action={<LinkButton href="/marketplace">{tr("Browse properties")}</LinkButton>} /></Page>
  const area = areaById(l.areaId)!
  const place = { ...pointPlace(l, 1000), name: l.title }
  const a = analyze(place, category, undefined, all)
  const saved = savedProperties.includes(l.id)
  const { price, per } = priceOf(l)
  const similar = all.filter((x) => x.id !== l.id && x.status !== "Draft" && x.deal === l.deal && (x.type === l.type || x.areaId === l.areaId)).slice(0, 3)
  const photos = l.photos ?? []
  const views = [...(photos.length ? photos.map((_, i) => tr("Photo {0}", i + 1)) : [tr("Outside")]), tr("Floor plan")]
  const sent = enquiries.filter((e) => e.listingId === l.id)
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <LinkButton variant="ghost" className="mb-4 -ml-4" href="/marketplace"><LuArrowLeft className="size-4" />{tr("Marketplace")}</LinkButton>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-8">
          <div>
            <div className="overflow-hidden rounded-xl border border-line">
              {view === views.length - 1 ? <FloorPlan listing={l} /> : photos.length ? <img src={photos[view]} alt={tr("{0}, photo {1}", l.title, view + 1)} className="aspect-[20/13] w-full object-cover" /> : <ListingPicture listing={l} className="aspect-[20/13] w-full" />}
            </div>
            <div role="group" aria-label={tr("Gallery")} className="mt-2 flex flex-wrap gap-2">{views.map((v, i) => <button key={v} type="button" aria-pressed={view === i} onClick={() => setView(i)} className={cn("min-h-11 rounded-lg border px-4 text-[15px]", view === i ? "border-link font-medium" : "border-line text-muted")}>{v}</button>)}</div>
          </div>
          <div><h1 className="text-3xl font-bold tracking-[-0.02em]">{tr(l.title)}</h1><p className="mt-1 text-muted">{tr("{0} in {1}, {2} m²", l.type, placeName(area, language), l.size)}</p>{!l.mine && l.isDemo !== false && <SampleTag className="mt-3" />}<p className="mt-4 max-w-[68ch]">{listingText(l)}</p></div>
          {!!l.features.length && <div><h2 className="text-xl font-bold">{tr("Features")}</h2><ul className="mt-3 grid gap-2 sm:grid-cols-2">{l.features.map((x) => <li key={x} className="flex items-center gap-3"><LuCheck className="size-4 text-link" aria-hidden="true" />{tr(x)}</li>)}</ul></div>}
          <div><h2 className="mb-3 text-xl font-bold">{tr("Location")}</h2><WorkMap className="h-80 rounded-xl border border-line" place={place} /></div>
        </div>
        <div className="grid gap-4 lg:sticky lg:top-20">
          <Panel>
            <p><span className="font-head text-3xl font-bold">{price}</span> <span className="text-muted">{per}</span></p>
            <p className="mt-2 flex items-center gap-2 text-[15px]">{l.verified ? <><LuBadgeCheck className="size-5 text-link" aria-hidden="true" />{tr("Verified listing")}</> : <span className="text-muted">{tr("Not verified yet")}</span>}</p>
            <p className="mt-4 border-t border-line pt-4">{tr("Location score for a {0}", categoryById(category).one)} <strong className="font-head text-xl">{a.score}</strong></p>
            <Button className="mt-4 w-full" onClick={() => { selectPlace(place); update({ analyzed: { place, category } }); go("/analysis") }}>{tr("Analyze this location")}</Button>
            <div className="mt-2 grid grid-cols-2 gap-2"><Button variant="outline" aria-pressed={saved} onClick={() => { toggleSavedProperty(l.id); void pushSaved(l.id, !saved) }}><LuHeart className={cn("size-5", saved && "fill-current")} />{saved ? tr("Saved") : tr("Save")}</Button><Button variant="outline" onClick={() => setAdding(true)}><LuFolderPlus className="size-5" />{tr("Project")}</Button></div>
          </Panel>
          <Panel title={l.mine ? tr("Your listing") : tr("Contact the agent")}>
            {l.mine ? <LinkButton variant="outline" href={`/my-properties/${l.id}/edit`}>{tr("Edit listing")}</LinkButton> : (
              <form noValidate className="grid gap-3" onSubmit={(e: { preventDefault: () => void }) => {
                e.preventDefault()
                if (!message.trim()) return setError(tr("Write a message first"))
                update((s) => ({ enquiries: [{ listingId: l.id, message: message.trim(), sent: today() }, ...s.enquiries] }))
                setMessage("")
                if (!config.apiUrl) return toast(tr("Message kept in this demo. It wasn't sent to anyone."))
                void sendInquiry(l.id, message.trim()).then((ok) => toast(ok ? tr("Message saved to the demo server. It wasn't sent to anyone.") : tr("Saved in this browser only. The Domroy server can't be reached.")))
              }}>
                <p>{tr(l.agent)}</p>
                <Textarea label={tr("Message")} placeholder={tr("Is this still available? I'd like to visit this week.")} value={message} error={error} onChange={(e: Change) => { setMessage(e.target.value); setError("") }} />
                <Button type="submit" variant="outline">{tr("Save message")}</Button>
                <p className="text-sm text-muted">{config.apiUrl ? tr("Demo only. Messages are saved on the demo server and not sent to anyone.") : tr("Demo only. Messages stay in this browser.")}</p>
                {sent.map((m, i) => <p key={i} className="rounded-lg bg-panel px-3 py-2 text-[15px]">{m.message}</p>)}
              </form>
            )}
          </Panel>
        </div>
      </div>
      {!!similar.length && <section className="mt-12"><h2 className="mb-4 text-xl font-bold">{tr("Similar properties")}</h2><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{similar.map((x) => <ListingCard key={x.id} listing={x} />)}</ul></section>}
      {adding && <AddToProject item={{ kind: "property", id: l.id }} onClose={() => setAdding(false)} />}
    </div>
  )
}
