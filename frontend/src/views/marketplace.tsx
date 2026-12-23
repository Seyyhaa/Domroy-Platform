"use client"

import { useState } from "react"
import { LuArrowLeft, LuBadgeCheck, LuCheck, LuFolderPlus, LuHeart } from "react-icons/lu"
import { AddToProject, Empty, ListingCard, ListingPicture, Page, Panel } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { Check, Choice, Input, Select, Textarea } from "@/components/ui/form"
import { SampleTag } from "@/components/ui/sample-tag"
import { useToast } from "@/components/ui/toast"
import { analyze, areaById, areas, categoryById, pointPlace, priceOf, type Listing } from "@/data/engine"
import { useGo } from "@/lib/routes"
import { allListings, placeName, selectPlace, today, toggleSavedProperty, update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

type Change = { target: { value: string } }
const blank = { q: "", area: "", type: "", max: "", verified: false, saved: false, sort: "new" }

export function Marketplace() {
  const state = useStore()
  const [deal, setDeal] = useState<"rent" | "sale">("rent")
  const [f, setF] = useState(blank)
  const set = (change: Partial<typeof blank>) => setF({ ...f, ...change })
  const shown = allListings(state).filter((l) => l.status !== "Draft" && l.deal === deal && (!f.area || l.areaId === f.area) && (!f.type || l.type === f.type) && (!Number(f.max) || l.price <= Number(f.max)) && (!f.verified || l.verified) && (!f.saved || state.savedProperties.includes(l.id)) && `${l.title} ${l.features.join(" ")}`.toLowerCase().includes(f.q.trim().toLowerCase()))
  if (f.sort === "low") shown.sort((a, b) => a.price - b.price)
  if (f.sort === "high") shown.sort((a, b) => b.price - a.price)
  if (f.sort === "size") shown.sort((a, b) => b.size - a.size)
  return (
    <Page title="Marketplace" text="Find a property, then check its location before you visit." action={<LinkButton href="/my-properties/new">Add property</LinkButton>}>
      <Panel>
        <Choice label="Rent or sale" hideLabel value={deal} onChange={(v) => { setDeal(v); set({ max: "" }) }} options={[{ value: "rent", label: "Rent" }, { value: "sale", label: "Sale" }]} />
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Input className="col-span-2 lg:col-span-1" label="Search" type="search" placeholder="Parking, lift" value={f.q} onChange={(e: Change) => set({ q: e.target.value })} />
          <Select label="Area" value={f.area} onChange={(e: Change) => set({ area: e.target.value })}><option value="">All areas</option>{areas.map((a) => <option key={a.id} value={a.id}>{placeName(a, state.language)}</option>)}</Select>
          <Select label="Type" value={f.type} onChange={(e: Change) => set({ type: e.target.value })}><option value="">All types</option><option>Shophouse</option><option>Office</option><option>Retail</option></Select>
          <Input label={deal === "rent" ? "Highest rent ($)" : "Highest price ($)"} type="number" min="0" inputMode="numeric" placeholder={deal === "rent" ? "1500" : "300000"} value={f.max} onChange={(e: Change) => set({ max: e.target.value })} />
          <Select label="Sort by" value={f.sort} onChange={(e: Change) => set({ sort: e.target.value })}><option value="new">Newest</option><option value="low">Lowest price</option><option value="high">Highest price</option><option value="size">Largest</option></Select>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-8"><Check label="Verified only" checked={f.verified} onChange={(verified) => set({ verified })} /><Check label="Saved only" checked={f.saved} onChange={(saved) => set({ saved })} /></div>
      </Panel>
      <p aria-live="polite" className="my-4 text-muted">{shown.length} {shown.length === 1 ? "property" : "properties"} for {deal}</p>
      {shown.length ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((l) => <ListingCard key={l.id} listing={l} />)}</ul>
        : <Empty title="No properties match" text="Try a higher price, another area or fewer filters." action={<Button variant="outline" onClick={() => setF(blank)}>Clear filters</Button>} />}
    </Page>
  )
}

function FloorPlan({ listing }: { listing: Listing }) {
  return (
    <svg viewBox="0 0 400 260" className="aspect-[20/13] w-full bg-panel" role="img" aria-label={`Example floor plan, ${listing.size} square meters`}>
      <g className="fill-bg stroke-link" strokeWidth="5"><path d="M70 40h260v180H70z" /><path d="M250 40v80h80M250 150v70M70 150h70" className="fill-none" /></g>
      <path d="M170 220h50M250 122v26" className="stroke-bg" strokeWidth="7" />
      <g className="fill-ink text-[14px]" textAnchor="middle"><text x="160" y="104">Main space</text><text x="290" y="84">Storage</text><text x="290" y="186">Kitchen</text><text x="104" y="190">Office</text><text x="200" y="244" className="fill-muted">Example layout, {listing.size} m²</text></g>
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
  if (!l) return <Page title="Property not found" sample={false}><Empty title="This listing isn't here" text="It may have been removed by its owner." action={<LinkButton href="/marketplace">Browse properties</LinkButton>} /></Page>
  const area = areaById(l.areaId)!
  const place = { ...pointPlace(l, 1000), name: l.title }
  const a = analyze(place, category, undefined, all)
  const saved = savedProperties.includes(l.id)
  const { price, per } = priceOf(l)
  const similar = all.filter((x) => x.id !== l.id && x.status !== "Draft" && x.deal === l.deal && (x.type === l.type || x.areaId === l.areaId)).slice(0, 3)
  const photos = l.photos ?? []
  const views = [...(photos.length ? photos.map((_, i) => `Photo ${i + 1}`) : ["Outside"]), "Floor plan"]
  const sent = enquiries.filter((e) => e.listingId === l.id)
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <LinkButton variant="ghost" className="mb-4 -ml-4" href="/marketplace"><LuArrowLeft className="size-4" />Marketplace</LinkButton>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-8">
          <div>
            <div className="overflow-hidden rounded-xl border border-line">
              {view === views.length - 1 ? <FloorPlan listing={l} /> : photos.length ? <img src={photos[view]} alt={`${l.title}, photo ${view + 1}`} className="aspect-[20/13] w-full object-cover" /> : <ListingPicture listing={l} className="aspect-[20/13] w-full" />}
            </div>
            <div role="group" aria-label="Gallery" className="mt-2 flex flex-wrap gap-2">{views.map((v, i) => <button key={v} type="button" aria-pressed={view === i} onClick={() => setView(i)} className={cn("min-h-11 rounded-lg border px-4 text-[15px]", view === i ? "border-link font-medium" : "border-line text-muted")}>{v}</button>)}</div>
          </div>
          <div><h1 className="text-3xl font-bold tracking-[-0.02em]">{l.title}</h1><p className="mt-1 text-muted">{l.type} in {placeName(area, language)}, {l.size} m²</p>{!l.mine && <SampleTag className="mt-3" />}<p className="mt-4 max-w-[68ch]">{l.description}</p></div>
          {!!l.features.length && <div><h2 className="text-xl font-bold">Features</h2><ul className="mt-3 grid gap-2 sm:grid-cols-2">{l.features.map((x) => <li key={x} className="flex items-center gap-3"><LuCheck className="size-4 text-link" aria-hidden="true" />{x}</li>)}</ul></div>}
          <div><h2 className="mb-3 text-xl font-bold">Location</h2><WorkMap className="h-80 rounded-xl border border-line" place={place} /></div>
        </div>
        <div className="grid gap-4 lg:sticky lg:top-20">
          <Panel>
            <p><span className="font-head text-3xl font-bold">{price}</span> <span className="text-muted">{per}</span></p>
            <p className="mt-2 flex items-center gap-2 text-[15px]">{l.verified ? <><LuBadgeCheck className="size-5 text-link" aria-hidden="true" />Verified listing</> : <span className="text-muted">Not verified yet</span>}</p>
            <p className="mt-4 border-t border-line pt-4">Location score <strong className="font-head text-xl">{a.score}</strong> for a {categoryById(category).one}</p>
            <Button className="mt-4 w-full" onClick={() => { selectPlace(place); update({ analyzed: { place, category } }); go("/analysis") }}>Analyze this location</Button>
            <div className="mt-2 grid grid-cols-2 gap-2"><Button variant="outline" aria-pressed={saved} onClick={() => toggleSavedProperty(l.id)}><LuHeart className={cn("size-5", saved && "fill-current")} />{saved ? "Saved" : "Save"}</Button><Button variant="outline" onClick={() => setAdding(true)}><LuFolderPlus className="size-5" />Project</Button></div>
          </Panel>
          <Panel title={l.mine ? "Your listing" : "Contact the agent"}>
            {l.mine ? <LinkButton variant="outline" href={`/my-properties/${l.id}/edit`}>Edit listing</LinkButton> : (
              <form noValidate className="grid gap-3" onSubmit={(e: { preventDefault: () => void }) => {
                e.preventDefault()
                if (!message.trim()) return setError("Write a message first")
                update((s) => ({ enquiries: [{ listingId: l.id, message: message.trim(), sent: today() }, ...s.enquiries] }))
                setMessage(""); toast("Message kept in this demo. It wasn't sent to anyone.")
              }}>
                <p>{l.agent}</p>
                <Textarea label="Message" placeholder="Is this still available? I'd like to visit this week." value={message} error={error} onChange={(e: Change) => { setMessage(e.target.value); setError("") }} />
                <Button type="submit" variant="outline">Save message</Button>
                <p className="text-sm text-muted">Demo only. Messages stay in this browser.</p>
                {sent.map((m, i) => <p key={i} className="rounded-lg bg-panel px-3 py-2 text-[15px]">{m.message}</p>)}
              </form>
            )}
          </Panel>
        </div>
      </div>
      {!!similar.length && <section className="mt-12"><h2 className="mb-4 text-xl font-bold">Similar properties</h2><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{similar.map((x) => <ListingCard key={x.id} listing={x} />)}</ul></section>}
      {adding && <AddToProject item={{ kind: "property", id: l.id }} onClose={() => setAdding(false)} />}
    </div>
  )
}
