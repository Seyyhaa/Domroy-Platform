import type { Metadata } from "next"
import { MyProperties } from "@/views/listings"

export const metadata: Metadata = { title: "My properties" }

export default function Page() {
  return <MyProperties />
}
