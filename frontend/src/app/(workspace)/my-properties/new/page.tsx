import type { Metadata } from "next"
import { ListingForm } from "@/views/listings"

export const metadata: Metadata = { title: "Add property" }

export default function Page() {
  return <ListingForm />
}
