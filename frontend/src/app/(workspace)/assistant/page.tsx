import type { Metadata } from "next"
import { ThidaPage } from "@/components/app/thida"

export const metadata: Metadata = { title: "Ask Thida" }

export default function Page() {
  return <ThidaPage />
}
