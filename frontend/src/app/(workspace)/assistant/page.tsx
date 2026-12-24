import type { Metadata } from "next"
import { AssistantPage } from "@/views/workspace"

export const metadata: Metadata = { title: "Thida" }

export default function Page() {
  return <AssistantPage />
}
