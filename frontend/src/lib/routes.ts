import { useRouter } from "next/navigation"
import { useCallback } from "react"

/** Move to another page from a click handler. Use next/link for normal links. */
export function useGo() {
  const router = useRouter()
  return useCallback((path: string) => router.push(toPath(path)), [router])
}

const renamed: Record<string, string> = {
  workspace: "/explore", explore: "/explore", "my-reports": "/reports", "add-property": "/my-properties/new", account: "/settings",
}
const same = ["overview", "analysis", "competitors", "compare", "marketplace", "my-properties", "assistant", "projects", "sign-in", "sign-up", "forgot-password"]

function fromOldRoute(route: string): string | null {
  const key = route.replace(/^\/+/, "")
  if (Object.hasOwn(renamed, key)) return renamed[key]
  if (same.includes(key)) return `/${key}`
  const [, kind, id] = key.match(/^(report|property|project|edit)-(.+)$/) ?? []
  if (kind === "report") return `/reports/${id}`
  if (kind === "property") return `/marketplace/${id}`
  if (kind === "project") return `/projects/${id}`
  if (kind === "edit") return `/my-properties/${id}/edit`
  return null
}

/** Recent searches and chats saved by the Vite version still hold its old route names. */
export const toPath = (route: string) => fromOldRoute(route) ?? (route.startsWith("/") ? route : `/${route}`)

/** "#report-sample" gives "/reports/sample". Homepage sections such as "#features" give null. */
export const fromOldHash = (hash: string) => fromOldRoute(decodeURIComponent(hash.replace(/^#/, "")))
