import type { Metadata } from "next"
import { Competitors } from "@/views/competitors"

export const metadata: Metadata = { title: "Competitors" }

export default function Page() {
  return <Competitors />
}
