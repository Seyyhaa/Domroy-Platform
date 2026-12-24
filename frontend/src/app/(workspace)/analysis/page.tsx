import type { Metadata } from "next"
import { AnalysisPage } from "@/views/analysis"

export const metadata: Metadata = { title: "Location analysis" }

export default function Page() {
  return <AnalysisPage />
}
