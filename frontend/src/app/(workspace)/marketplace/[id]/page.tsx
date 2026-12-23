import type { Metadata } from "next"
import { PropertyDetail } from "@/views/marketplace"

export const metadata: Metadata = { title: "Property" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PropertyDetail key={id} id={id} />
}
