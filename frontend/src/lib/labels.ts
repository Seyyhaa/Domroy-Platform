import { getLanguage, tr, trIn } from "./i18n"
import type { Listing, PropertyType, Radius, Sangkat } from "./api"
import type { Language } from "./i18n"

export const count = (n: number) => n.toLocaleString("en-US")
export const meters = (m: number) => (m < 1000 ? tr("{0} m", Math.round(m)) : tr("{0} km", (m / 1000).toFixed(1)))
export const radiusName = (r: Radius) => (r === 500 ? tr("500 m") : r === 1000 ? tr("1 km") : tr("2 km"))

const propertyNames: Record<PropertyType, string> = { house: "House", apartment: "Apartment", land: "Land", shop_house: "Shop house", commercial: "Commercial space" }
export const propertyName = (t: PropertyType) => tr(propertyNames[t])
/** The owner's own title, or one made from the type. */
export const listingTitleIn = (language: Language, l: Pick<Listing, "property_type" | "transaction_type"> & { title?: string }) =>
  l.title || trIn(language, l.transaction_type === "rent" ? "{0} for rent" : "{0} for sale", propertyNames[l.property_type])
export const listingTitle = (l: Parameters<typeof listingTitleIn>[1]) => listingTitleIn(getLanguage(), l)
export const listingPriceIn = (language: Language, l: Pick<Listing, "price_usd" | "transaction_type">) =>
  l.transaction_type === "rent" ? trIn(language, "{0} a month", `$${count(l.price_usd)}`) : `$${count(l.price_usd)}`
export const listingPrice = (l: Pick<Listing, "price_usd" | "transaction_type">) => listingPriceIn(getLanguage(), l)
export const sangkatName = (s: Pick<Sangkat, "name" | "name_km"> | undefined, language: Language) => (!s ? tr("Phnom Penh") : language === "km" ? s.name_km : s.name)
/** A name from the API in the chosen language. Falls back to our own Khmer texts. */
export const nameOf = (item: { name: string; name_km?: string }, language: Language) => (language === "km" && item.name_km) || tr(item.name)
export const day = (iso: string) => iso.slice(0, 10)
