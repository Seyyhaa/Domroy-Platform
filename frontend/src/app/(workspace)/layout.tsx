import type { ReactNode } from "react"
import { ClientReady } from "@/components/app/client-ready"
import { Shell } from "@/components/app/shell"

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <ClientReady>
      <Shell>{children}</Shell>
    </ClientReady>
  )
}
