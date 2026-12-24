"use client"

import dynamic from "next/dynamic"
import { useState } from "react"
import { LoadError } from "@/components/app/listing"
import { Empty, Page, Panel } from "@/components/app/parts"
import { RolePicker } from "@/components/app/role-picker"
import { Button, LinkButton } from "@/components/ui/button"
import { Choice, Input, Select } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { addListing, ApiError, changeListing, getListing, getMyListings, propertyTypes, useData, type Listing, type PropertyType } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { count, day, listingPrice, listingTitle, propertyName } from "@/lib/labels"
import { useGo } from "@/lib/routes"
import { canPost, useSession } from "@/lib/session"

const PinMap = dynamic(() => import("@/components/app/pin-map"), { ssr: false, loading: () => <div className="skeleton size-full" /> })
type Change = { target: { value: string } }
const messageOf = (e: unknown) => tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.")

/** Explains what is missing before someone can add a listing, or returns null when nothing is. */
function useGate(next: string) {
  const user = useSession()
  if (user === undefined) return <div className="skeleton h-40" role="status" aria-label={tr("Loading")} />
  if (!user) return <Empty title={tr("Sign in to add a listing")} text={tr("The map and the marketplace work without an account.")} action={<div className="flex gap-2"><LinkButton href={`/sign-in?next=${next}`}>{tr("Sign In")}</LinkButton><LinkButton variant="outline" href={`/sign-up?next=${next}`}>{tr("Create an account")}</LinkButton></div>} />
  if (!canPost(user)) return <Panel title={tr("Choose your account type")}><RolePicker user={user} /></Panel>
  return null
}

export function MyProperties() {
  const gate = useGate("/my-properties")
  const user = useSession()
  const { data, error, loading, reload } = useData(gate ? null : `mine-${user?.id}`, getMyListings)
  const [busy, setBusy] = useState("")
  const toast = useToast()
  const toggle = async (l: Listing) => {
    setBusy(l.id)
    const status = l.status === "active" ? "inactive" : "active"
    try { await changeListing(l.id, { status }); toast(status === "active" ? tr("The listing is active again.") : tr("The listing is hidden from the marketplace.")); reload() }
    catch (e) { toast(messageOf(e)) }
    setBusy("")
  }
  return (
    <Page sample={false} title={tr("My Properties")} action={!gate && <LinkButton href="/my-properties/new">{tr("Add property")}</LinkButton>}>
      {gate ?? (loading ? <div className="skeleton h-40" role="status" aria-label={tr("Loading")} />
        : error ? <LoadError message={error.message} onRetry={reload} />
        : !data?.length ? <Empty title={tr("No listings yet")} text={tr("Add a property and it will appear here and in the marketplace.")} />
        : (
          <ul className="grid gap-3">
            {data.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-bg p-4">
                <div><p className="font-semibold">{listingTitle(l)}</p><p className="text-[15px] text-muted">{listingPrice(l)} · {count(l.size_m2)} m²</p><p className="mt-1 text-sm">{l.status === "active" ? tr("Active") : tr("Inactive")} · {tr("Updated {0}", day(l.updated_at))}</p></div>
                <div className="flex flex-wrap gap-1">
                  <Button variant="ghost" disabled={busy === l.id} onClick={() => void toggle(l)}>{l.status === "active" ? tr("Mark as inactive") : tr("Make active")}</Button>
                  <LinkButton variant="ghost" href={`/marketplace/${l.id}`}>{tr("View")}</LinkButton>
                  <LinkButton variant="outline" href={`/my-properties/${l.id}/edit`}>{tr("Edit")}</LinkButton>
                </div>
              </li>
            ))}
          </ul>
        ))}
    </Page>
  )
}

export function ListingForm({ id }: { id?: string }) {
  const gate = useGate(id ? `/my-properties/${id}/edit` : "/my-properties/new")
  const { data, error, loading, reload } = useData(id && !gate ? id : null, () => getListing(id ?? ""))
  return (
    <Page sample={false} title={id ? tr("Edit property") : tr("Add property")}>
      {gate ?? (error ? <LoadError message={error.message} onRetry={reload} />
        : loading ? <div className="skeleton h-96" role="status" aria-label={tr("Loading")} />
        : <Form key={data?.id ?? "new"} listing={data} />)}
    </Page>
  )
}

function Form({ listing }: { listing?: Listing }) {
  const go = useGo()
  const toast = useToast()
  const [deal, setDeal] = useState(listing?.transaction_type ?? "rent")
  const [type, setType] = useState<PropertyType>(listing?.property_type ?? "shop_house")
  const [price, setPrice] = useState(listing ? String(listing.price_usd) : "")
  const [size, setSize] = useState(listing ? String(listing.size_m2) : "")
  const [contact, setContact] = useState(listing?.contact ?? "")
  const [pin, setPin] = useState<{ lat: number; lon: number } | null>(listing ? { lat: listing.lat, lon: listing.lon } : null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const e: Record<string, string> = {}
    if (!(Number(price) > 0)) e.price = tr("Enter a price above 0")
    if (!(Number(size) > 0)) e.size = tr("Enter the size in m²")
    if (contact.trim().length < 5) e.contact = tr("Enter an email or phone number")
    if (!pin) e.pin = tr("Click the map to place the pin")
    setErrors(e)
    if (Object.keys(e).length || !pin) return
    setBusy(true)
    const input = { transaction_type: deal, property_type: type, price_usd: Number(price), size_m2: Number(size), contact: contact.trim(), ...pin }
    try {
      await (listing ? changeListing(listing.id, input) : addListing(input))
      toast(listing ? tr("Changes saved.") : tr("Your listing is in the marketplace."))
      go("/my-properties")
    } catch (problem) {
      const outside = problem instanceof ApiError && problem.code === "outside_city"
      setErrors({ [outside ? "pin" : "form"]: messageOf(problem) })
      setBusy(false)
    }
  }

  return (
    <form noValidate className="grid gap-4 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <Panel title={tr("Details")}>
        <div className="grid gap-4">
          <Choice label={tr("Offer")} value={deal} onChange={setDeal} options={[{ value: "rent", label: tr("Rent") }, { value: "sale", label: tr("Sale") }]} />
          <Select label={tr("Property type")} value={type} onChange={(e: Change) => setType(e.target.value as PropertyType)}>{propertyTypes.map((t) => <option key={t} value={t}>{propertyName(t)}</option>)}</Select>
          <Input label={deal === "rent" ? tr("Rent per month ($)") : tr("Sale price ($)")} type="number" min="0" inputMode="decimal" value={price} error={errors.price} onChange={(e: Change) => setPrice(e.target.value)} />
          <Input label={tr("Size (m²)")} type="number" min="0" inputMode="decimal" value={size} error={errors.size} onChange={(e: Change) => setSize(e.target.value)} />
          <Input label={tr("Email or phone")} hint={tr("Everyone who opens the listing can see this.")} maxLength={120} value={contact} error={errors.contact} onChange={(e: Change) => setContact(e.target.value)} />
        </div>
      </Panel>
      <Panel title={tr("Location")}>
        <p className="mb-3 text-muted">{tr("Click the map to place the pin exactly.")}</p>
        <div className="isolate h-96 overflow-hidden rounded-lg border border-line"><PinMap pin={pin} onPick={(lat, lon) => { setPin({ lat, lon }); setErrors(({ pin: _, ...rest }) => rest) }} /></div>
        <p role="alert" className="mt-2 text-sm font-medium text-acc empty:hidden">{errors.pin}</p>
      </Panel>
      <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
        <Button type="submit" disabled={busy}>{busy ? tr("Saving...") : listing ? tr("Save changes") : tr("Publish listing")}</Button>
        <LinkButton variant="ghost" href="/my-properties">{tr("Cancel")}</LinkButton>
        <p role="alert" className="text-sm font-medium text-acc empty:hidden">{errors.form}</p>
      </div>
    </form>
  )
}

