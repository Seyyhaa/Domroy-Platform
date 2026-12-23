import type { Metadata } from "next"
import { Account } from "@/views/workspace"

export const metadata: Metadata = { title: "Settings" }

export default function Page() {
  return <Account />
}
