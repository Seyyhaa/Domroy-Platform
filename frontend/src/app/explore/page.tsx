import type { Metadata } from "next"
import { ClientReady } from "@/components/app/client-ready"
import { ExploreScreen } from "@/workspace/explore-screen"

export const metadata: Metadata = { title: "Explore map" }

export default function Page() {
  return (
    <ClientReady>
      <ExploreScreen />
    </ClientReady>
  )
}
