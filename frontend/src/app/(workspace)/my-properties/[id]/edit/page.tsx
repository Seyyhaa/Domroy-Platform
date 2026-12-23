import type { Metadata } from "next"
import { ListingForm } from "@/views/listings"

export const metadata: Metadata = { title: "Edit property" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ListingForm key={id} id={id} />
}
