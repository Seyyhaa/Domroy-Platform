"use client"

import { tr } from "@/lib/i18n"
import { useState } from "react"
import { LuCheck, LuEye, LuImagePlus, LuPencil, LuTrash2, LuX } from "react-icons/lu"
import { Empty, ListingPicture, Page, Panel } from "@/components/app/parts"
import { WorkMap } from "@/components/app/work-map"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/dialog"
import { Choice, Input, Select, Textarea } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { areaById, areas, priceOf, propertyTypes, type Listing, type PropertyType } from "@/data/engine"
import { isWater, km, onMap, type Pt } from "@/data/geo"
import { useGo } from "@/lib/routes"
import { getState, newId, placeName, update, useStore, type ListingDraft } from "@/lib/store"
import { config } from "@/lib/config"
import { pushListing, removeListing } from "@/lib/sync"
import { cn } from "@/lib/utils"

type Change = { target: { value: string } }
const offlineNote = () => tr("Saved in this browser only. The Domroy server can't be reached.")
export function MyProperties() {
  const { myListings, language, draft } = useStore()
  const [remove, setRemove] = useState<Listing | null>(null)
  const toast = useToast()
  return (
    <Page sample={false} title={tr("My Properties")} text={config.apiUrl ? tr("Listings you've added. The marketplace shows the published ones to everyone.") : tr("Listings you've added. They're stored in this browser only.")} action={<LinkButton href="/my-properties/new">{tr("Add property")}</LinkButton>}>
      {draft && <p className="mb-4 flex flex-wrap items-center gap-x-4 rounded-lg border border-line bg-panel px-4 py-2.5 text-sm">{tr("You have an unfinished listing.")}{" "}<LinkButton variant="ghost" href="/my-properties/new">{tr("Continue")}</LinkButton></p>}
      {!myListings.length ? <Empty title={tr("No listings yet")} text={tr("Add a property and it will appear here and in the marketplace.")} /> : (
        <ul className="grid gap-3">{myListings.map((l) => (
          <li key={l.id} className="grid items-center gap-4 rounded-lg border border-line bg-bg p-3 sm:grid-cols-[140px_1fr_auto]">
            <ListingPicture listing={l} className="h-24 w-full rounded-lg" />
            <div><p className="font-semibold">{l.title}</p><p className="text-[15px] text-muted">{tr("{0} in {1}, {2} {3}", l.type, placeName(areaById(l.areaId)!, language), priceOf(l).price, priceOf(l).per)}</p><p className="mt-1 text-[15px]">{tr(l.status ?? "Draft")}{l.status === "Published" ? `, ${tr("not verified yet")}` : ""}</p></div>
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" onClick={() => { const status = l.status === "Published" ? "Draft" : "Published"; update((s) => ({ myListings: s.myListings.map((x) => (x.id === l.id ? { ...x, status } : x)) })); void pushListing({ ...l, status }).then((ok) => { if (!ok) toast(offlineNote()) }); toast(status === "Published" ? tr("Listing published.") : tr("Listing hidden from the marketplace.")) }}>{l.status === "Published" ? tr("Unpublish") : tr("Publish")}</Button>
              <LinkButton variant="icon" aria-label={tr("View {0}", l.title)} href={`/marketplace/${l.id}`}><LuEye className="size-5" /></LinkButton>
              <LinkButton variant="icon" aria-label={tr("Edit {0}", l.title)} href={`/my-properties/${l.id}/edit`}><LuPencil className="size-5" /></LinkButton>
              <Button variant="icon" aria-label={tr("Delete {0}", l.title)} onClick={() => setRemove(l)}><LuTrash2 className="size-5" /></Button>
            </div>
          </li>))}</ul>
      )}
      {remove && <ConfirmDialog title={tr("Delete this listing?")} text={tr("“{0}” will be removed from the marketplace. This can't be undone.", remove.title)} action={tr("Delete listing")} onClose={() => setRemove(null)}
        onConfirm={() => { update((s) => ({ myListings: s.myListings.filter((x) => x.id !== remove.id), savedProperties: s.savedProperties.filter((x) => x !== remove.id), projects: s.projects.map((p) => ({ ...p, items: p.items.filter((i) => i.id !== remove.id) })) })); toast(tr("Listing deleted.")); void removeListing(remove.id) }} />}
    </Page>
  )
}

const blank = (): ListingDraft => ({ title: "", type: "Shophouse", deal: "rent", price: "", size: "", description: "", features: "", areaId: "", x: 0, y: 0, photos: [], agent: getState().user?.name ?? "", contact: getState().user?.email ?? "" })
const steps = ["Details", "Location", "Photos", "Contact", "Review"]

/** Shrinks a photo so several fit in the browser's storage. */
const shrink = (file: File) => new Promise<string>((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable")) }
  img.onload = () => {
    const k = Math.min(1, 900 / Math.max(img.width, img.height))
    const c = document.createElement("canvas")
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
    URL.revokeObjectURL(url)
    resolve(c.toDataURL("image/jpeg", 0.72))
  }
  img.src = url
})

export function ListingForm({ id }: { id?: string }) {
  const go = useGo()
  const { draft, myListings, language } = useStore()
  const editing = id ? myListings.find((l) => l.id === id) : undefined
  const [d, setD] = useState<ListingDraft>(() => editing
    ? { title: editing.title, type: editing.type, deal: editing.deal, price: String(editing.price), size: String(editing.size), description: editing.description, features: editing.features.join(", "), areaId: editing.areaId, x: editing.x, y: editing.y, photos: editing.photos ?? [], agent: editing.agent.split(" | ")[0], contact: editing.agent.split(" | ")[1] ?? "" }
    : draft ?? blank())
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [photoNote, setPhotoNote] = useState("")
  const toast = useToast()
  if (id && !editing) return <Page sample={false} title={tr("Listing not found")}><Empty title={tr("This listing isn't here")} text={tr("It may have been deleted.")} action={<LinkButton href="/my-properties">{tr("My properties")}</LinkButton>} /></Page>

  const set = (change: Partial<ListingDraft>) => { const next = { ...d, ...change }; setD(next); if (!id) update({ draft: next }) }
  const check = (i: number) => {
    const e: Record<string, string> = {}
    if (i === 0) { if (!d.title.trim()) e.title = tr("Enter a title"); if (!(Number(d.price) > 0)) e.price = tr("Enter a price above 0"); if (!(Number(d.size) > 0)) e.size = tr("Enter the size in m²") }
    if (i === 1 && !d.areaId) e.area = tr("Choose an area or click the map")
    if (i === 3) { if (!d.agent.trim()) e.agent = tr("Enter a contact name"); if (!/^\S+@\S+\.\S+$|^[+\d][\d\s-]{6,}$/.test(d.contact.trim())) e.contact = tr("Enter an email or phone number") }
    return e
  }
  const next = () => { const e = check(step); setErrors(e); if (!Object.keys(e).length) setStep(step + 1) }
  const pin = (q: Pt) => {
    if (!onMap(q)) return
    if (isWater(q)) return toast(tr("That point is in the river. Choose a point on land."))
    set({ x: Math.round(q.x), y: Math.round(q.y), areaId: areas.reduce((m, a) => (km(a, q) < km(m, q) ? a : m)).id })
  }
  const addPhotos = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, 4 - d.photos.length)
    try { const added = await Promise.all(list.map(shrink)); set({ photos: [...d.photos, ...added] }); setPhotoNote(added.length ? tr("{0} added.", added.length) : tr("You can add up to 4 photos.")) }
    catch { setPhotoNote(tr("One of those files couldn't be read. Use JPG, PNG or WebP images.")) }
  }
  const save = (status: "Published" | "Draft") => {
    const bad = [0, 1, 3].find((i) => Object.keys(check(i)).length)
    if (bad !== undefined) { setErrors(check(bad)); setStep(bad); return }
    const listing: Listing = { id: id ?? `mine-${newId()}`, title: d.title.trim(), type: d.type as PropertyType, deal: d.deal as "rent" | "sale", price: Number(d.price), size: Number(d.size), description: d.description.trim() || tr("{0} in {1}.", d.type, areaById(d.areaId)!.name), features: d.features.split(",").map((x) => x.trim()).filter(Boolean), areaId: d.areaId, x: d.x, y: d.y, verified: false, agent: `${d.agent.trim()} | ${d.contact.trim()}`, photos: d.photos, mine: true, status }
    const kept = update((s) => ({ myListings: id ? s.myListings.map((l) => (l.id === id ? listing : l)) : [listing, ...s.myListings], ...(id ? {} : { draft: null }) }))
    toast(!kept ? tr("Saved for now, but this browser is out of space and may forget it. Use fewer photos.") : status === "Published" ? tr("Listing published. It's in the marketplace now.") : tr("Saved as a draft."))
    void pushListing(listing).then((ok) => { if (!ok) toast(offlineNote()) })
    go("/my-properties")
  }
  const pinPlace = d.areaId ? { id: "pin", name: "Property", x: d.x, y: d.y, radius: 150 } : null
  return (
    <Page sample={false} title={id ? tr("Edit property") : tr("Add property")} text={id ? undefined : tr("Your progress is kept in this browser until you publish.")}>
      <ol className="mb-8 flex flex-wrap gap-x-6 gap-y-2">{steps.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined}><button type="button" disabled={i > step} onClick={() => setStep(i)} className={cn("flex min-h-11 items-center gap-2 disabled:cursor-default", i === step ? "font-semibold" : "text-muted")}><span className={cn("grid size-7 place-items-center rounded-full border text-sm", i <= step ? "border-link bg-link text-bg" : "border-line")}>{i < step ? <LuCheck className="size-4" /> : i + 1}</span>{tr(s)}</button></li>)}</ol>
      <Panel>
        {step === 0 && <div className="grid gap-4 sm:grid-cols-2">
          <Input className="sm:col-span-2" label={tr("Title")} placeholder={tr("Corner shophouse near the market")} value={d.title} error={errors.title} onChange={(e: Change) => set({ title: e.target.value })} />
          <Choice label={tr("Offer")} value={d.deal} onChange={(deal) => set({ deal })} options={[{ value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
          <Select label={tr("Property type")} value={d.type} onChange={(e: Change) => set({ type: e.target.value })}>{propertyTypes.map((x) => <option key={x} value={x}>{tr(x)}</option>)}</Select>
          <Input label={d.deal === "rent" ? tr("Rent per month ($)") : tr("Sale price ($)")} type="number" min="0" inputMode="numeric" value={d.price} error={errors.price} onChange={(e: Change) => set({ price: e.target.value })} />
          <Input label={tr("Size (m²)")} type="number" min="0" inputMode="numeric" value={d.size} error={errors.size} onChange={(e: Change) => set({ size: e.target.value })} />
          <Input className="sm:col-span-2" label={tr("Features")} hint={tr("Separate with commas, such as Lift, Car parking")} value={d.features} onChange={(e: Change) => set({ features: e.target.value })} />
          <Textarea className="sm:col-span-2" label={tr("Description (optional)")} value={d.description} onChange={(e: Change) => set({ description: e.target.value })} />
        </div>}
        {step === 1 && <div className="grid gap-4">
          <Select label={tr("Area")} className="sm:max-w-xs" value={d.areaId} error={errors.area} onChange={(e: Change) => { const a = areaById(e.target.value); if (a) set({ areaId: a.id, x: a.x, y: a.y }) }}><option value="">{tr("Choose an area")}</option>{areas.map((a) => <option key={a.id} value={a.id}>{placeName(a, language)}</option>)}</Select>
          <p className="text-muted">{tr("Click the map to place the pin exactly.")}</p>
          <WorkMap className="h-96 rounded-lg border border-line" place={pinPlace} onPick={pin} />
        </div>}
        {step === 2 && <div>
          <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 text-center focus-within:outline-2 focus-within:outline-link hover:border-link"><LuImagePlus className="size-7 text-link" /><span className="font-medium">{tr("Choose photos")}</span><span className="text-sm text-muted">{tr("Up to 4. A sample photo is used if you add none.")}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e: { target: HTMLInputElement }) => { void addPhotos(e.target.files).then(() => { e.target.value = "" }) }} /></label>
          <p aria-live="polite" className="mt-2 text-[15px]">{photoNote}</p>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{d.photos.map((p, i) => <li key={i} className="relative"><img src={p} alt={tr("Photo {0}", i + 1)} className="aspect-[4/3] w-full rounded-lg object-cover" /><button type="button" aria-label={tr("Remove photo {0}", i + 1)} onClick={() => set({ photos: d.photos.filter((_, j) => j !== i) })} className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-bg"><LuX className="size-4" /></button></li>)}</ul>
        </div>}
        {step === 3 && <div className="grid gap-4 sm:grid-cols-2"><Input label={tr("Contact name")} value={d.agent} error={errors.agent} onChange={(e: Change) => set({ agent: e.target.value })} /><Input label={tr("Email or phone")} value={d.contact} error={errors.contact} onChange={(e: Change) => set({ contact: e.target.value })} /></div>}
        {step === 4 && <dl className="grid gap-x-8 sm:grid-cols-2">{[[tr("Title"), d.title], [tr("Offer"), d.deal === "rent" ? tr("Rent") : tr("Sale")], [tr("Type"), tr(d.type)], [tr("Price"), `$${Number(d.price).toLocaleString("en-US")} ${d.deal === "rent" ? tr("a month") : tr("for sale")}`], [tr("Size"), `${d.size} m²`], [tr("Area"), d.areaId ? placeName(areaById(d.areaId)!, language) : ""], [tr("Features"), d.features || tr("None")], [tr("Photos"), String(d.photos.length || tr("None"))], [tr("Contact"), `${d.agent}, ${d.contact}`]].map(([k, v]) => <div key={k} className="border-t border-line py-3"><dt className="text-sm text-muted">{tr(k)}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl>}
      </Panel>
      <div className="mt-6 flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={() => (step ? setStep(step - 1) : go("/my-properties"))}>{step ? tr("Back") : tr("Cancel")}</Button>
        <div className="flex gap-2">{step === 4 && <Button variant="outline" onClick={() => save("Draft")}>{tr("Save as draft")}</Button>}{step < 4 ? <Button onClick={next}>{tr("Continue")}</Button> : <Button onClick={() => save("Published")}>{editing?.status === "Published" ? tr("Save changes") : tr("Publish listing")}</Button>}</div>
      </div>
    </Page>
  )
}
