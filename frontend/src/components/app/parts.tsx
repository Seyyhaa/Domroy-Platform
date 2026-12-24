import { tr } from "@/lib/i18n"
import Image from "next/image"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { LuCheck, LuHeart, LuTriangleAlert } from "react-icons/lu"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input, Select } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import officePhoto from "@/assets/office.png"
import shopfrontPhoto from "@/assets/shopfront.png"
import shophousePhoto from "@/assets/shophouse.png"
import { areaById, areas, localName, placeOf, typeName, usePlaceTypes, type Analysis } from "@/data/engine"
import { getSangkats, useData, type Listing, type PlaceTypes, type Radius } from "@/lib/api"
import { count, listingPrice, listingTitle, propertyName, radiusName, sangkatName } from "@/lib/labels"
import { newId, placeName, today, toggleSavedProperty, update, useStore, type ItemRef } from "@/lib/store"
import { cn } from "@/lib/utils"

export function Page({ title, text, action, children }: { title: string; text?: string; action?: ReactNode; children: ReactNode; /** No longer used. */ sample?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">{title}</h1>
          {text && <p className="mt-1 max-w-[64ch] text-muted">{text}</p>}
        </div>
        {action}
      </header>
      {children}
    </div>
  )
}
export function Panel({ title, action, className, children }: { title?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-lg border border-line bg-bg p-4 sm:p-6", className)}>
      {title && <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">{title}</h2>{action}</div>}
      {children}
    </section>
  )
}
export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-6 py-12 text-center">
      <p className="font-head text-lg font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-[44ch] text-muted">{text}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
export const textLink = "font-medium text-link underline decoration-line underline-offset-4 hover:decoration-current"

export function Meter({ label, value, max = 100, strong }: { label: string; value: number | null; max?: number; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(96px,132px)_1fr_minmax(28px,auto)] items-center gap-3 text-[15px]">
      <dt className={strong ? "font-semibold" : "text-muted"}>{label}</dt>
      <dd aria-hidden="true" className="h-2 rounded-full bg-panel"><div className="h-full rounded-full bg-link" style={{ width: `${Math.min(100, ((value ?? 0) / max) * 100)}%` }} /></dd>
      <dd className="text-right font-medium tabular-nums">{value === null ? tr("No data") : count(value)}</dd>
    </div>
  )
}
export function ScoreParts({ a }: { a: Analysis }) {
  return <dl className="grid gap-2"><Meter label={tr("Demand")} value={a.demand} /><Meter label={tr("Access")} value={null} /><Meter label={tr("Room to compete")} value={a.room} /></dl>
}

/** People living within each distance. No open data says how many people pass by. */
export function PeopleChart({ a, className }: { a: Analysis; className?: string }) {
  const max = Math.max(1, ...a.rows.map((r) => r.people))
  return (
    <figure className={className}>
      <figcaption className="font-semibold">{tr("People living nearby, by distance")}</figcaption>
      <ol className="mt-4 grid h-52 grid-cols-3 items-end gap-1 sm:gap-3">
        {a.rows.map(({ radius, people }) => (
          <li key={radius} title={tr("{0} people live within {1}", count(people), radiusName(radius as Radius))} className="group flex h-full flex-col justify-end text-center text-[13px]">
            <span className="tabular-nums">{count(people)}</span>
            <span aria-hidden="true" className={cn("mt-1 rounded-t-sm group-hover:bg-link", radius === a.place.radius ? "bg-link" : "bg-sky/60")} style={{ height: `${(people / max) * 72}%` }} />
            <span className="whitespace-nowrap border-t border-line pt-2 text-muted">{radiusName(radius as Radius)}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}
export function ProsCons({ a }: { a: Analysis }) {
  const lists = [[tr("Strengths"), a.strengths, LuCheck], [tr("Weaknesses"), a.weaknesses, LuTriangleAlert]] as const
  return (
    <div className="grid gap-8 md:grid-cols-2">
      {lists.map(([title, items, Icon]) => (
        <div key={title}>
          <h3 className="font-bold">{title}</h3>
          <ul className="mt-3 grid gap-3">{items.map((t) => <li key={t} className="flex gap-3"><Icon className="mt-1 size-4 shrink-0 text-link" aria-hidden="true" /><span>{t}</span></li>)}</ul>
        </div>
      ))}
    </div>
  )
}

/* Pictures of a kind of building, not of the property itself. Land has none. */
const kindPhoto = { shophouse: shophousePhoto, office: officePhoto, shopfront: shopfrontPhoto }
export const pictureKind = (l: Listing): keyof typeof kindPhoto | null =>
  l.property_type === "land" ? null : l.property_type === "apartment" || /office|clinic/i.test(l.title) ? "office" : l.property_type === "commercial" ? "shopfront" : "shophouse"
export function ListingPicture({ listing, className }: { listing: Listing; className?: string }) {
  /* The API sends people's own photos already small, so there is nothing for next/image to do. */
  // eslint-disable-next-line @next/next/no-img-element
  if (listing.photos[0]) return <img src={listing.photos[0]} alt={listingTitle(listing)} loading="lazy" className={cn("object-cover", className)} />
  const kind = pictureKind(listing)
  if (!kind) return <div className={cn("grid place-items-center bg-panel text-muted", className)}>{propertyName(listing.property_type)}</div>
  return <Image src={kindPhoto[kind]} alt={tr("Example picture of a {0}", propertyName(listing.property_type))} sizes="(min-width: 1024px) 720px, 100vw" className={cn("object-cover", className)} />
}
export function ListingCard({ listing }: { listing: Listing }) {
  const { savedProperties, language } = useStore()
  const saved = savedProperties.includes(listing.id)
  const sangkats = useData("sangkats", getSangkats)
  const title = listingTitle(listing)
  return (
    <li className="group relative overflow-hidden rounded-lg border border-line bg-bg transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-28px_rgb(0_0_0/0.35)]">
      <Link href={`/marketplace/${listing.id}`} className="block hover:[&_h3]:underline">
        <div className="overflow-hidden">
          <ListingPicture listing={listing} className="aspect-[20/13] w-full transition-transform duration-500 group-hover:scale-[1.03]" />
        </div>
        <div className="p-4">
          <p><span className="font-head text-xl font-bold">{listingPrice(listing)}</span></p>
          <h3 className="mt-1 font-bold underline-offset-4">{title}</h3>
          <p className="text-muted">{sangkatName(sangkats.data?.find((s) => s.sangkat_id === listing.sangkat_id), language)}</p>
          <p className="mt-3 flex justify-between gap-2 border-t border-line pt-3 text-[15px]"><span>{tr("{0}, {1} m²", propertyName(listing.property_type), count(listing.size_m2))}</span><span className={listing.is_demo ? "font-medium text-link" : "text-muted"}>{listing.is_demo ? tr("Demo data") : tr("Not checked")}</span></p>
        </div>
      </Link>
      <button type="button" aria-pressed={saved} aria-label={`${saved ? tr("Unsave") : tr("Save")} ${title}`} onClick={() => toggleSavedProperty(listing.id)}
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-bg text-link"><LuHeart className={cn("size-5", saved && "fill-current")} /></button>
    </li>
  )
}

/** Every business type of the open data. Types without a score still show their places. */
export function TypeOptions({ types, category }: { types?: PlaceTypes; category: string }) {
  if (!types) return <option value={category}>{tr("Loading")}</option>
  return types.groups?.map((g) => {
    const list = types.place_types.filter((t) => t.group === g.id)
    return list.length > 0 && <optgroup key={g.id} label={typeName(g)}>{list.map((t) => <option key={t.id} value={t.id}>{typeName(t)}{t.has_score ? "" : ` (${tr("no score")})`}</option>)}</optgroup>
  })
}

/** Area and business type, shared by every page that reads the map data. */
export function PlacePicker({ children }: { children?: ReactNode }) {
  const { place, category, language } = useStore()
  const custom = place && !areaById(place.id)
  const { data: types } = usePlaceTypes()
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Select label={tr("Location")} value={place?.id ?? ""} onChange={(e: { target: { value: string } }) => { const a = areaById(e.target.value); if (a) update({ place: placeOf(a, place?.radius) }) }}>
        {!place && <option value="">{tr("Choose an area")}</option>}
        {custom && <option value={place.id}>{localName(place)}</option>}
        {areas.map((a) => <option key={a.id} value={a.id}>{placeName(a, language)}</option>)}
      </Select>
      <Select label={tr("Business type")} value={category} onChange={(e: { target: { value: string } }) => update({ category: e.target.value })}>
        <TypeOptions types={types} category={category} />
      </Select>
      <Select label={tr("Radius")} disabled={!place} value={place?.radius ?? 1000} onChange={(e: { target: { value: string } }) => place && update({ place: { ...place, radius: Number(e.target.value) as Radius } })}>
        <option value={500}>500 m</option><option value={1000}>{tr("1 km")}</option><option value={2000}>{tr("2 km")}</option>
      </Select>
      {children}
    </div>
  )
}

export function AddToProject({ item, onClose }: { item: ItemRef; onClose: () => void }) {
  const { projects } = useStore()
  const [name, setName] = useState("")
  const [error, setError] = useState("")
  const toast = useToast()
  const has = (id: string) => projects.find((p) => p.id === id)!.items.some((i) => i.kind === item.kind && i.id === item.id)
  const add = (id: string, label: string) => {
    if (!has(id)) update((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, items: [...p.items, item] } : p)) }))
    toast(tr("Added to {0}.", label))
    onClose()
  }
  return (
    <Dialog title={tr("Save to project")} onClose={onClose}>
      <ul className="grid gap-2">
        {projects.map((p) => <li key={p.id}><Button variant="outline" className="w-full justify-between" disabled={has(p.id)} onClick={() => add(p.id, p.name)}>{p.name}<span className="text-sm font-normal text-muted">{has(p.id) ? tr("Already added") : tr("Items: {0}", p.items.length)}</span></Button></li>)}
      </ul>
      <form className="mt-6 grid gap-3" onSubmit={(e: { preventDefault: () => void }) => {
        e.preventDefault()
        if (!name.trim()) return setError(tr("Enter a project name"))
        update((s) => ({ projects: [{ id: newId(), name: name.trim(), items: [item], created: today() }, ...s.projects] }))
        toast(tr("Added to {0}.", name.trim()))
        onClose()
      }}>
        <Input label={tr("New project")} placeholder={tr("Second branch")} value={name} error={error} onChange={(e: { target: { value: string } }) => { setName(e.target.value); setError("") }} />
        <Button type="submit">{tr("Create and save")}</Button>
      </form>
    </Dialog>
  )
}
