"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { LuCheck, LuEye, LuImagePlus, LuPencil, LuTrash2, LuX } from "react-icons/lu"
import { LoadError } from "@/components/app/load-error"
import { Empty, ListingPicture, Page, Panel } from "@/components/app/parts"
import { ConfirmEmailNote } from "@/components/app/confirm-email-note"
import { RolePicker } from "@/components/app/role-picker"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/dialog"
import { Choice, Input, Select, Textarea } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { addListing, ApiError, changeListing, deleteListing, getListing, getMyListings, getSangkats, propertyTypes, setListingPhotos, useData, type Deal, type Listing, type ListingStatus, type PropertyType } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, listingPrice, listingTitle, propertyName, sangkatName } from "@/lib/labels"
import { useGo } from "@/lib/routes"
import { canPost, useSendsEmail, useSession } from "@/lib/session"
import { update, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

const PinMap = dynamic(() => import("@/components/app/pin-map"), { ssr: false, loading: () => <div className="skeleton size-full" /> })
const messageOf = (e: unknown) => tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.")

/** Explains what is missing before someone can add a listing, or returns null when nothing is. */
function useGate(next: string) {
  const user = useSession()
  if (user === undefined) return <div className="skeleton h-40" role="status" aria-label={tr("Loading")} />
  if (!user) return <Empty title={tr("Sign in to add a listing")} text={tr("The map and the marketplace work without an account.")} action={<div className="flex gap-2"><LinkButton href={`/sign-in?next=${next}`}>{tr("Sign In")}</LinkButton><LinkButton variant="outline" href={`/sign-up?next=${next}`}>{tr("Create an account")}</LinkButton></div>} />
  if (!canPost(user)) return <Panel title={tr("Choose your account type")}><RolePicker user={user} /></Panel>
  return null
}

/** An unfinished new listing, kept in this browser until it is saved. */
type Draft = { title: string; type: PropertyType; deal: Deal; price: string; size: string; description: string; features: string; pin: { lat: number; lon: number } | null; photos: string[]; agent: string; contact: string }
const DRAFT_KEY = "domroy-listing-draft"
const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null } catch { return null } }
export const forgetDraft = () => keepDraft(null)
const keepDraft = (draft: Draft | null) => { try { if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); else localStorage.removeItem(DRAFT_KEY) } catch { /* the form still works */ } }

type Change = { target: { value: string } }
export function MyProperties() {
  const { language } = useStore()
  const gate = useGate("/my-properties")
  const user = useSession()
  const { data, error, loading, reload } = useData(gate ? null : `mine-${user?.id}`, getMyListings)
  const sangkats = useData("sangkats", getSangkats)
  const [draft] = useState(readDraft)
  const [remove, setRemove] = useState<Listing | null>(null)
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try { await work(); toast(done); reload() } catch (e) { toast(messageOf(e)) }
    setBusy(false)
  }
  const list = data ?? []
  return (
    <Page title={tr("My Properties")} text={tr("Listings you've added, and your drafts.")} action={<LinkButton href="/my-properties/new">{tr("Add property")}</LinkButton>}>
      {!gate && draft && <p className="mb-4 flex flex-wrap items-center gap-x-4 rounded-lg border border-line bg-panel px-4 py-2.5 text-sm">{tr("You have an unfinished listing.")}{" "}<LinkButton variant="ghost" href="/my-properties/new">{tr("Continue")}</LinkButton></p>}
      {gate ? gate : loading ? <div className="skeleton h-40" role="status" aria-label={tr("Loading")} /> : error ? <LoadError message={error.message} onRetry={reload} /> : !list.length ? <Empty title={tr("No listings yet")} text={tr("Add a property and it will appear here and in the marketplace.")} /> : (
        <ul className="grid gap-3">{list.map((l) => (
          <li key={l.id} className="grid items-center gap-4 rounded-lg border border-line bg-bg p-3 sm:grid-cols-[140px_1fr_auto]">
            <ListingPicture listing={l} className="h-24 w-full rounded-lg" />
            <div><p className="font-semibold">{listingTitle(l)}</p><p className="text-[15px] text-muted">{tr("{0} in {1}, {2}", propertyName(l.property_type), sangkatName(sangkats.data?.find((x) => x.sangkat_id === l.sangkat_id), language), listingPrice(l))}</p><p className="mt-1 text-[15px]">{l.status === "active" ? tr("Published") : tr("Draft")}{l.status === "active" ? `, ${tr("not checked by Domroy")}` : ""}</p></div>
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" disabled={busy} onClick={() => { const status = l.status === "active" ? "inactive" : "active"; void run(() => changeListing(l.id, { status }), status === "active" ? tr("Listing published.") : tr("Listing hidden from the marketplace.")) }}>{l.status === "active" ? tr("Unpublish") : tr("Publish")}</Button>
              <LinkButton variant="icon" aria-label={tr("View {0}", listingTitle(l))} href={`/marketplace/${l.id}`}><LuEye className="size-5" /></LinkButton>
              <LinkButton variant="icon" aria-label={tr("Edit {0}", listingTitle(l))} href={`/my-properties/${l.id}/edit`}><LuPencil className="size-5" /></LinkButton>
              <Button variant="icon" aria-label={tr("Delete {0}", listingTitle(l))} onClick={() => setRemove(l)}><LuTrash2 className="size-5" /></Button>
            </div>
          </li>))}</ul>
      )}
      {remove && <ConfirmDialog title={tr("Delete this listing?")} text={tr("“{0}” will be removed from the marketplace. This can't be undone.", listingTitle(remove))} action={tr("Delete listing")} onClose={() => setRemove(null)}
        onConfirm={() => void run(async () => {
          await deleteListing(remove.id)
          update((x) => ({ savedProperties: x.savedProperties.filter((id) => id !== remove.id), projects: x.projects.map((p) => ({ ...p, items: p.items.filter((i) => i.id !== remove.id) })) }))
        }, tr("Listing deleted."))} />}
    </Page>
  )
}

const blank = (agent: string): Draft => ({ title: "", type: "shop_house", deal: "rent", price: "", size: "", description: "", features: "", pin: null, photos: [], agent, contact: "" })
const split = (contact: string) => (contact.includes(" | ") ? contact.split(" | ") : ["", contact])
const draftOf = (l: Listing): Draft => ({ title: l.title, type: l.property_type, deal: l.transaction_type, price: String(l.price_usd), size: String(l.size_m2), description: l.description, features: l.features.join(", "), pin: { lat: l.lat, lon: l.lon }, photos: l.photos, agent: split(l.contact ?? "")[0], contact: split(l.contact ?? "")[1] })
const featureList = (text: string) => text.split(",").map((x) => x.trim()).filter(Boolean)
const steps = ["Details", "Location", "Photos", "Contact", "Review"]

/** Makes a photo small enough to send. Drawing it again also removes the place and time a phone saves inside it. */
const shrink = (file: File) => new Promise<string>((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable")) }
  img.onload = () => {
    const k = Math.min(1, 1000 / Math.max(img.width, img.height))
    const c = document.createElement("canvas")
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
    URL.revokeObjectURL(url)
    /* The API takes 300 KB a photo, which is 400 KB as text. */
    const tries = [0.75, 0.6, 0.45, 0.3].map((quality) => () => c.toDataURL("image/jpeg", quality))
    for (const attempt of tries) { const photo = attempt(); if (photo.length < 400_000) return resolve(photo) }
    reject(new Error("too big"))
  }
  img.src = url
})

export function ListingForm({ id }: { id?: string }) {
  const user = useSession()
  const gate = useGate(id ? `/my-properties/${id}/edit` : "/my-properties/new")
  const sendsEmail = useSendsEmail()
  const confirm = !id && user && sendsEmail && !user.email_confirmed ? <ConfirmEmailNote user={user} /> : null
  const { data, error, loading, reload } = useData(id && !gate ? id : null, () => getListing(id ?? ""))
  if (error?.status === 404) return <Page title={tr("Listing not found")}><Empty title={tr("This listing isn't here")} text={tr("It may have been deleted.")} action={<LinkButton href="/my-properties">{tr("My properties")}</LinkButton>} /></Page>
  return (
    <Page title={id ? tr("Edit property") : tr("Add property")} text={id ? undefined : tr("Your progress is kept in this browser until you publish.")}>
      {(id && gate) || (error ? <LoadError message={error.message} onRetry={reload} />
        : loading ? <div className="skeleton h-96" role="status" aria-label={tr("Loading")} />
        : <Wizard key={data?.id ?? "new"} listing={data} agent={user?.name ?? ""} gate={gate ?? confirm} />)}
    </Page>
  )
}

/** Anyone can fill in the form. Only saving needs an account, and the draft waits in this browser until then. */
function Wizard({ listing, agent, gate }: { listing?: Listing; agent: string; gate: ReactNode }) {
  const go = useGo()
  const { language } = useStore()
  const id = listing?.id
  const sangkats = useData("sangkats", getSangkats).data ?? []
  const [d, setD] = useState<Draft>(() => (listing ? draftOf(listing) : readDraft() ?? blank(agent)))
  /* The chosen Sangkat only moves the map and the pin. The API works out the real one from the pin. */
  const [areaId, setAreaId] = useState("")
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [photoNote, setPhotoNote] = useState("")
  const [busy, setBusy] = useState(false)
  /* Set once the listing exists, so trying again after a failed photo doesn't add a second one. */
  const savedId = useRef(id)
  const toast = useToast()
  useEffect(() => { if (!id && !savedId.current) keepDraft(d) }, [d, id])

  const set = (change: Partial<Draft>) => setD((x) => ({ ...x, ...change }))
  const check = (i: number) => {
    const e: Record<string, string> = {}
    if (i === 0) { if (!d.title.trim()) e.title = tr("Enter a title"); if (!(Number(d.price) > 0)) e.price = tr("Enter a price above 0"); if (!(Number(d.size) > 0)) e.size = tr("Enter the size in m²") }
    if (i === 0 && (featureList(d.features).length > 12 || featureList(d.features).some((x) => x.length > 40))) e.features = tr("Use up to 12 short features")
    if (i === 1 && !d.pin) e.area = tr("Choose an area or click the map")
    if (i === 3) { if (!d.agent.trim()) e.agent = tr("Enter a contact name"); if (!/^\S+@\S+\.\S+$|^[+\d][\d\s-]{6,}$/.test(d.contact.trim())) e.contact = tr("Enter an email or phone number") }
    return e
  }
  const next = () => { const e = check(step); setErrors(e); if (!Object.keys(e).length) setStep(step + 1) }
  const addPhotos = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, 4 - d.photos.length)
    try { const added = await Promise.all(list.map(shrink)); setD((x) => ({ ...x, photos: [...x.photos, ...added].slice(0, 4) })); setPhotoNote(added.length ? tr("{0} added.", added.length) : tr("You can add up to 4 photos.")) }
    catch { setPhotoNote(tr("One of those files couldn't be read. Use JPG, PNG or WebP images.")) }
  }
  const save = async (status: ListingStatus) => {
    const bad = [0, 1, 3].find((i) => Object.keys(check(i)).length)
    if (bad !== undefined) { setErrors(check(bad)); setStep(bad); return }
    if (!d.pin) return
    const input = { title: d.title.trim(), transaction_type: d.deal, property_type: d.type, price_usd: Number(d.price), size_m2: Number(d.size), description: d.description.trim(), features: featureList(d.features), contact: `${d.agent.trim()} | ${d.contact.trim()}`, status, ...d.pin }
    const photosChanged = d.photos.join() !== (listing?.photos ?? []).join()
    setBusy(true)
    try {
      if (savedId.current) await changeListing(savedId.current, input)
      else savedId.current = (await addListing(input)).id
      if (!id) keepDraft(null)
      if (photosChanged) await setListingPhotos(savedId.current, d.photos)
      toast(status === "active" ? tr("Listing published. It's in the marketplace now.") : tr("Saved as a draft."))
      go("/my-properties")
    } catch (e) {
      if (e instanceof ApiError && e.code === "outside_city") { setErrors({ area: messageOf(e) }); setStep(1) }
      else toast(messageOf(e))
      setBusy(false)
    }
  }
  return (
    <>
      <ol className="mb-8 flex flex-wrap gap-x-6 gap-y-2">{steps.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined}><button type="button" disabled={i > step} onClick={() => setStep(i)} className={cn("flex min-h-11 items-center gap-2 disabled:cursor-default", i === step ? "font-semibold" : "text-muted")}><span className={cn("grid size-7 place-items-center rounded-full border text-sm", i <= step ? "border-link bg-link text-bg" : "border-line")}>{i < step ? <LuCheck className="size-4" /> : i + 1}</span>{tr(s)}</button></li>)}</ol>
      <Panel>
        {step === 0 && <div className="grid gap-4 sm:grid-cols-2">
          <Input className="sm:col-span-2" label={tr("Title")} maxLength={100} placeholder={tr("Corner shophouse near the market")} value={d.title} error={errors.title} onChange={(e: Change) => set({ title: e.target.value })} />
          <Choice label={tr("Offer")} value={d.deal} onChange={(deal) => set({ deal })} options={[{ value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
          <Select label={tr("Property type")} value={d.type} onChange={(e: Change) => set({ type: e.target.value as PropertyType })}>{propertyTypes.map((x) => <option key={x} value={x}>{propertyName(x)}</option>)}</Select>
          <Input label={d.deal === "rent" ? tr("Rent per month ($)") : tr("Sale price ($)")} type="number" min="0" inputMode="numeric" value={d.price} error={errors.price} onChange={(e: Change) => set({ price: e.target.value })} />
          <Input label={tr("Size (m²)")} type="number" min="0" inputMode="numeric" value={d.size} error={errors.size} onChange={(e: Change) => set({ size: e.target.value })} />
          <Input className="sm:col-span-2" label={tr("Features")} hint={tr("Separate with commas, such as Lift, Car parking")} value={d.features} error={errors.features} onChange={(e: Change) => set({ features: e.target.value })} />
          <Textarea className="sm:col-span-2" label={tr("Description (optional)")} maxLength={1000} value={d.description} onChange={(e: Change) => set({ description: e.target.value })} />
        </div>}
        {step === 1 && <div className="grid gap-4">
          <Select label={tr("Area")} className="sm:max-w-xs" value={areaId} error={errors.area} onChange={(e: Change) => { const a = sangkats.find((x) => x.sangkat_id === e.target.value); setAreaId(e.target.value); if (a) set({ pin: { lat: a.label_lat, lon: a.label_lon } }) }}><option value="">{d.pin ? tr("Pin on the map") : tr("Choose an area")}</option>{sangkats.map((a) => <option key={a.sangkat_id} value={a.sangkat_id}>{sangkatName(a, language)}, {tr(a.khan)}</option>)}</Select>
          <p className="text-muted">{tr("Click the map to place the pin exactly.")}</p>
          <div className="isolate h-96 overflow-hidden rounded-lg border border-line"><PinMap key={areaId} pin={d.pin} onPick={(lat, lon) => { set({ pin: { lat, lon } }); setErrors({}) }} /></div>
        </div>}
        {step === 2 && <div>
          <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 text-center focus-within:outline-2 focus-within:outline-link hover:border-link"><LuImagePlus className="size-7 text-link" /><span className="font-medium">{tr("Choose photos")}</span><span className="text-sm text-muted">{tr("Up to 4. An example picture is used if you add none.")}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e: { target: HTMLInputElement }) => { void addPhotos(e.target.files).then(() => { e.target.value = "" }) }} /></label>
          <p aria-live="polite" className="mt-2 text-[15px]">{photoNote}</p>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{d.photos.map((p, i) => <li key={i} className="relative">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p} alt={tr("Photo {0}", i + 1)} className="aspect-[4/3] w-full rounded-lg object-cover" /><button type="button" aria-label={tr("Remove photo {0}", i + 1)} onClick={() => set({ photos: d.photos.filter((_, j) => j !== i) })} className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-bg"><LuX className="size-4" /></button></li>)}</ul>
        </div>}
        {step === 3 && <div className="grid gap-4 sm:grid-cols-2"><Input label={tr("Contact name")} maxLength={50} value={d.agent} error={errors.agent} onChange={(e: Change) => set({ agent: e.target.value })} /><Input label={tr("Email or phone")} hint={tr("Everyone who opens the listing can see this.")} maxLength={60} value={d.contact} error={errors.contact} onChange={(e: Change) => set({ contact: e.target.value })} /></div>}
        {step === 4 && <dl className="grid gap-x-8 sm:grid-cols-2">{[[tr("Title"), d.title], [tr("Offer"), d.deal === "rent" ? tr("Rent") : tr("Sale")], [tr("Type"), propertyName(d.type)], [tr("Price"), listingPrice({ price_usd: Number(d.price), transaction_type: d.deal })], [tr("Size"), `${count(Number(d.size))} m²`], [tr("Area"), areaId ? sangkatName(sangkats.find((x) => x.sangkat_id === areaId), language) : tr("Pin on the map")], [tr("Features"), d.features || tr("None")], [tr("Photos"), String(d.photos.length || tr("None"))], [tr("Contact"), `${d.agent}, ${d.contact}`]].map(([k, v]) => <div key={k} className="border-t border-line py-3"><dt className="text-sm text-muted">{tr(k)}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl>}
      </Panel>
      {step === 4 && gate && <div className="mt-6">{gate}</div>}
      <div className="mt-6 flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={() => (step ? setStep(step - 1) : go("/my-properties"))}>{step ? tr("Back") : tr("Cancel")}</Button>
        <div className="flex gap-2">{step === 4 && <Button variant="outline" disabled={busy || !!gate} onClick={() => void save("inactive")}>{tr("Save as draft")}</Button>}{step < 4 ? <Button onClick={next}>{tr("Continue")}</Button> : <Button disabled={busy || !!gate} onClick={() => void save("active")}>{busy ? tr("Saving...") : listing?.status === "active" ? tr("Save changes") : tr("Publish listing")}</Button>}</div>
      </div>
    </>
  )
}
