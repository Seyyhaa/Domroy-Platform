import Link from "next/link"
import office from "@/assets/office.png"
import shopfront from "@/assets/shopfront.png"
import shophouse from "@/assets/shophouse.png"
import { listingPrice, listingTitle, sangkatName, day, count } from "@/lib/labels"
import { tr } from "@/lib/i18n"
import type { Listing, Sangkat } from "@/lib/api"
import { useStore } from "@/lib/store"

/** Example photos. Listings have no photos of their own yet. */
export const listingPhoto = { commercial: shopfront, shop_house: shophouse, house: shophouse, apartment: office, land: shopfront } as const

/** Says where a listing comes from. No listing is ever called verified. */
export function ListingSource({ listing }: { listing: Listing }) {
  return listing.is_demo ? (
    <span className="inline-block w-fit rounded-md border border-acc px-2 py-0.5 text-[13px] font-semibold text-ink">{tr("Demo data")}</span>
  ) : (
    <span className="text-[13px] text-muted">{tr("Posted by a user, not checked by Domroy")}</span>
  )
}

export function ListingCard({ listing, sangkat }: { listing: Listing; sangkat?: Sangkat }) {
  const { language } = useStore()
  return (
    <li>
      <Link href={`/marketplace/${listing.id}`} className="grid gap-1 rounded-lg border border-line bg-bg p-4 transition-colors hover:border-link">
        <span className="font-head text-lg font-bold">{listingPrice(listing)}</span>
        <span className="font-semibold">{listingTitle(listing)}</span>
        <span className="text-sm text-muted">{sangkatName(sangkat, language)} · {count(listing.size_m2)} m²</span>
        <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <ListingSource listing={listing} />
          <span className="text-[13px] text-muted">{tr("Updated {0}", day(listing.updated_at))}</span>
        </span>
      </Link>
    </li>
  )
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
      <p>{tr(message)}</p>
      <button type="button" onClick={onRetry} className="mt-1 font-semibold text-link underline underline-offset-4">{tr("Try again")}</button>
    </div>
  )
}
