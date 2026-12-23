import { LanguageToggle } from "@/components/ui/language-toggle"
import { tr } from "@/lib/i18n"
import Link from "next/link"
import type { ComponentType, SVGProps } from "react"
import {
  BuildingIcon,
  ChartIcon,
  ChatIcon,
  FileIcon,
  FolderIcon,
  HomeIcon,
  LogoMark,
  LogoutIcon,
  MapIcon,
  ScaleIcon,
  SettingsIcon,
  SidebarIcon,
  StoreIcon,
  TargetIcon,
} from "@/components/home/icons"
import { DEMO_USER } from "@/lib/session"
import { useStore } from "@/lib/store"
import type { Area } from "./data"

type NavItem = {
  id: string
  label: string
  href: string
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>
}

export const workspaceNavGroups: { title: string; items: NavItem[] }[] = [
  {
    title: "Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/overview", icon: HomeIcon },
      { id: "explore", label: "Explore Map", href: "/explore", icon: MapIcon },
      { id: "analysis", label: "Location Analysis", href: "/analysis", icon: ChartIcon },
      { id: "competitors", label: "Competitors", href: "/competitors", icon: TargetIcon },
      { id: "compare", label: "Compare Areas", href: "/compare", icon: ScaleIcon },
      { id: "reports", label: "Reports", href: "/reports", icon: FileIcon },
      { id: "assistant", label: "AI Assistant", href: "/assistant", icon: ChatIcon },
    ],
  },
  {
    title: "Property",
    items: [
      { id: "marketplace", label: "Marketplace", href: "/marketplace", icon: StoreIcon },
      { id: "my-properties", label: "My Properties", href: "/my-properties", icon: BuildingIcon },
    ],
  },
  {
    title: "Account",
    items: [
      { id: "projects", label: "Saved Projects", href: "/projects", icon: FolderIcon },
      { id: "settings", label: "Settings", href: "/settings", icon: SettingsIcon },
    ],
  },
]

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SD"
  )
}

type Props = {
  open: boolean
  isDesktop: boolean
  activeRoute?: string
  onClose: () => void
  recent: Area[]
  onPickArea: (a: Area) => void
  onSignOut: () => void
}

export default function Sidebar({
  open,
  isDesktop,
  activeRoute = "explore",
  onClose,
  recent,
  onPickArea,
  onSignOut,
}: Props) {
  const { user } = useStore()
  const account = user ?? DEMO_USER

  const panel = (
    <div className="flex h-full w-72 flex-col border-r border-line bg-bg">
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <Link href="/" aria-label={tr("Domroy homepage")} className="rounded-lg">
          <LogoMark className="text-ink" />
        </Link>
        <LanguageToggle text="none" className="ml-auto mr-1" />
        <button
          type="button"
          onClick={onClose}
          className="grid size-10 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink"
          aria-label={tr("Hide sidebar")}
          title={isDesktop ? tr("Hide sidebar (Ctrl+B)") : tr("Close menu")}
        >
          <SidebarIcon size={20} />
        </button>
      </div>

      <nav aria-label={tr("Workspace")} className="flex-1 overflow-x-hidden overflow-y-auto px-3 pb-4">
        {workspaceNavGroups.map((g) => (
          <div key={g.title} className="mt-4 first:mt-1">
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{tr(g.title)}</p>
            <ul className="space-y-0.5">
              {g.items.map(({ id, label, href, icon: Icon }) => {
                const active = id === activeRoute
                return (
                  <li key={id}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active ? "bg-panel text-ink" : "text-muted hover:bg-panel hover:text-ink"
                      }`}
                    >
                      <Icon size={18} className={active ? "text-link" : ""} />
                      {tr(label)}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}

        <div className="mt-6">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{tr("Recent areas")}</p>
          {recent.length === 0 ? (
            <p className="px-3 text-sm text-muted">{tr("Areas you open will show here.")}</p>
          ) : (
            <ul className="space-y-0.5">
              {recent.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => onPickArea(a)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-panel hover:text-ink"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-panel font-heading text-xs font-bold text-ink">
                      {a.score}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{tr(a.name)}</span>
                      <span className="block truncate text-xs">{tr(a.district)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </nav>

      <div className="shrink-0 border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Link
            href="/settings"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-blue font-heading text-sm font-bold text-sky [color-scheme:dark]"
            aria-label={tr("Account settings for {0}", account.name)}
          >
            {initialsOf(account.name)}
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{account.name}</p>
            <p className="truncate text-xs text-muted">{account.email}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink"
            aria-label={tr("Sign out")}
            title={tr("Sign out")}
          >
            <LogoutIcon size={18} />
          </button>
        </div>
      </div>
    </div>
  )

  if (isDesktop) {
    return (
      <aside
        aria-label={tr("Sidebar")}
        aria-hidden={!open}
        inert={!open}
        className={`relative z-20 h-full shrink-0 overflow-hidden transition-[width] duration-300 ease-out ${open ? "w-72" : "w-0"}`}
      >
        {panel}
      </aside>
    )
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-deep/50 transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        aria-label={tr("Sidebar")}
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-y-0 left-0 z-50 shadow-2xl transition-transform duration-300 ease-out ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        {panel}
      </aside>
    </>
  )
}
