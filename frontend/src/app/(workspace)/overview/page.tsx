import type { Metadata } from "next"
import { Overview } from "@/views/workspace"

export const metadata: Metadata = { title: "Overview" }

export default function Page() {
  return <Overview />
}
