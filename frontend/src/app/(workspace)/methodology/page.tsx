import type { Metadata } from "next"
import { Methodology } from "@/views/methodology"

export const metadata: Metadata = { title: "Data and method" }

export default function Page() {
  return <Methodology />
}
