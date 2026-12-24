import type { Metadata } from "next"
import { AssistantPage } from "@/views/workspace"

export const metadata: Metadata = { title: "Meakea" }

export default function Page() {
  return <AssistantPage />
}
