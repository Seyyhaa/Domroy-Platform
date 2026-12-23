import type { Metadata } from "next"
import { Compare } from "@/views/compare"

export const metadata: Metadata = { title: "Compare areas" }

export default function Page() {
  return <Compare />
}
