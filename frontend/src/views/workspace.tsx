"use client"

import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useState } from "react"
import { LuArrowLeft, LuPencil, LuTrash2, LuX } from "react-icons/lu"
import { Empty, Page, Panel, textLink } from "@/components/app/parts"
import { ArrowRightIcon, BuildingIcon, FileIcon, FolderIcon, PinIcon } from "@/components/home/icons"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog, Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { listingLine, localName, radiusLabel, reportTitle, useScores } from "@/data/engine"
import { getListings, useData, type Listing } from "@/lib/api"
import { useSession } from "@/lib/session"
import { useGo } from "@/lib/routes"
import { dateLabel, newId, placeName, selectPlace, today, toggleSavedArea, update, useStore, type ItemRef, type Project, type State } from "@/lib/store"

type Change = { target: { value: string } }

export function Overview() {
  const go = useGo()
  const s = useStore()
  const user = useSession()
  const { recent, savedAreas, reports, projects, category, language, savedProperties } = s
  const row =
    "flex min-h-14 w-full items-center justify-between gap-4 border-t border-line py-2.5 text-left transition-colors hover:text-link"
  const listings = useData("listings", () => getListings())
  const properties = (listings.data ?? []).filter((l) => savedProperties.includes(l.id))
  const areaScore = useScores(savedAreas.map((place) => ({ place, category })))
  const latest = reports.slice(0, 4)
  const reportScore = useScores(latest)
  const stats = [
    { label: tr("Reports saved"), value: reports.length, href: "/reports", icon: FileIcon },
    { label: tr("Saved areas"), value: savedAreas.length, href: "/explore", icon: PinIcon },
    { label: tr("Saved properties"), value: properties.length, href: "/marketplace", icon: BuildingIcon },
    { label: tr("Saved projects"), value: projects.length, href: "/projects", icon: FolderIcon },
  ]

  return (
    <Page
      title={user ? tr("Welcome back, {0}", user.name.split(/\s+/)[0]) : tr("Overview")}
      text={tr("Pick up where you left off across Phnom Penh areas, reports, and saved listings.")}
      action={
        <LinkButton href="/explore">
          {tr("Explore a location")}
          <ArrowRightIcon size={18} />
        </LinkButton>
      }
    >
      <dl className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="group flex items-center justify-between rounded-lg border border-line bg-bg p-5 transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-link/60 hover:shadow-[0_16px_32px_-24px_rgb(0_0_0/0.35)]"
          >
            <div>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="mt-1 font-heading text-3xl font-extrabold text-ink">{value}</dd>
            </div>
            <span className="grid size-10 place-items-center rounded-lg bg-panel text-link transition-colors group-hover:bg-blue group-hover:text-sky">
              <Icon size={20} />
            </span>
          </Link>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tr("Recent activity")}>
          {recent.length ? (
            <ul>
              {recent.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={row}
                    onClick={() => {
                      if (r.place) selectPlace(r.place)
                      go(r.route)
                    }}
                  >
                    <strong className="font-medium text-ink">{localName({ name: r.label })}</strong>
                    <span className="rounded-md bg-panel px-2.5 py-0.5 text-xs font-medium text-muted">
                      {r.place ? tr("Location") : tr("Property")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{tr("Locations and properties you open will appear here.")}</p>
          )}
        </Panel>

        <Panel title={tr("Saved areas")} action={<Link href="/explore" className={textLink}>{tr("Open map")}</Link>}>
          {savedAreas.length ? (
            <ul>
              {savedAreas.map((p, i) => (
                <li key={p.id} className="flex items-center gap-2 border-t border-line">
                  <button
                    type="button"
                    className="flex min-h-14 flex-1 items-center justify-between gap-4 py-2 text-left hover:text-link"
                    onClick={() => {
                      selectPlace(p)
                      go("/explore")
                    }}
                  >
                    <span>
                      <strong className="font-medium text-ink">{placeName(p, language)}</strong>
                      <span className="block text-xs text-muted">{radiusLabel(p)}</span>
                    </span>
                    <span
                      className="grid size-9 place-items-center rounded-md bg-panel font-heading text-sm font-bold text-ink"
                      title={tr("Room to compete")}
                    >
                      {areaScore(i)}
                    </span>
                  </button>
                  <Button variant="icon" aria-label={tr("Remove {0}", localName(p))} onClick={() => toggleSavedArea(p)}>
                    <LuX className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{tr("Save areas to compare and revisit them quickly.")}</p>
          )}
        </Panel>

        <Panel title={tr("Latest reports")} action={<Link href="/reports" className={textLink}>{tr("All reports")}</Link>}>
          {reports.length ? (
            <ul>
              {latest.map((r, i) => (
                <li key={r.id}>
                  <Link href={`/reports/${r.id}`} className={row}>
                    <span>
                      <strong className="font-medium text-ink">{reportTitle(r)}</strong>
                      <span className="block text-xs text-muted">
                        {tr(r.status)} · {dateLabel(r.created)}
                      </span>
                    </span>
                    <span className="grid size-9 place-items-center rounded-md bg-panel font-heading text-sm font-bold text-ink">
                      {reportScore(i)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{tr("Reports you save will show here.")}</p>
          )}
        </Panel>

        <Panel title={tr("Saved properties")} action={<Link href="/marketplace" className={textLink}>{tr("Marketplace")}</Link>}>
          {properties.length ? (
            <ul>
              {properties.map((l) => (
                <li key={l.id}>
                  <Link href={`/marketplace/${l.id}`} className={row}>
                    <strong className="font-medium text-ink">{listingLine(l).title}</strong>
                    <span className="font-heading text-sm font-bold text-ink">{listingLine(l).price}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{tr("Use the heart icon on any listing in Marketplace to save it.")}</p>
          )}
        </Panel>
      </div>
    </Page>
  )
}

const itemInfo = (i: ItemRef, s: State, listings: Listing[], go: (path: string) => void) => {
  if (i.kind === "report") {
    const r = s.reports.find((x) => x.id === i.id)
    return r && { title: reportTitle(r), detail: tr("Report · {0}", dateLabel(r.created)), open: () => go(`/reports/${r.id}`) }
  }
  if (i.kind === "property") {
    const l = listings.find((x) => x.id === i.id)
    return l && { title: listingLine(l).title, detail: tr("Property · {0}", listingLine(l).price), open: () => go(`/marketplace/${l.id}`) }
  }
  return (
    i.place && {
      title: placeName(i.place, s.language),
      detail: tr("Area · {0}", radiusLabel(i.place)),
      open: () => {
        selectPlace(i.place!)
        go("/explore")
      },
    }
  )
}

function NameDialog({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [name, setName] = useState(project?.name ?? "")
  const [error, setError] = useState("")
  return (
    <Dialog title={project ? tr("Rename project") : tr("New project")} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e: { preventDefault: () => void }) => {
          e.preventDefault()
          if (!name.trim()) return setError(tr("Enter a project name"))
          update((s) => ({
            projects: project
              ? s.projects.map((p) => (p.id === project.id ? { ...p, name: name.trim() } : p))
              : [{ id: newId(), name: name.trim(), items: [], created: today() }, ...s.projects],
          }))
          onClose()
        }}
      >
        <Input autoFocus label={tr("Project name")} value={name} error={error} onChange={(e: Change) => { setName(e.target.value); setError("") }} />
        <Button type="submit">{project ? tr("Save name") : tr("Create project")}</Button>
      </form>
    </Dialog>
  )
}

export function Projects() {
  const { projects } = useStore()
  const [creating, setCreating] = useState(false)
  return (
    <Page title={tr("Saved Projects")} text={tr("Keep reports, areas and properties for one plan together.")} action={<Button onClick={() => setCreating(true)}>{tr("New project")}</Button>}>
      {projects.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}`}
                className="group flex h-full flex-col justify-between rounded-lg border border-line bg-bg p-6 transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-link/60 hover:shadow-[0_16px_32px_-24px_rgb(0_0_0/0.35)]"
              >
                <div>
                  <span className="grid size-10 place-items-center rounded-lg bg-panel text-link">
                    <FolderIcon size={20} />
                  </span>
                  <h2 className="mt-4 text-lg font-bold text-ink">{p.name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {tr("Items: {0}", p.items.length)} · {tr("Created {0}", dateLabel(p.created))}
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-link">
                  {tr("Open project")}
                  <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={tr("No projects yet")} text={tr("Create one, then add reports, areas and properties to it.")} />
      )}
      {creating && <NameDialog onClose={() => setCreating(false)} />}
    </Page>
  )
}

export function ProjectDetail({ id }: { id: string }) {
  const go = useGo()
  const s = useStore()
  const project = s.projects.find((p) => p.id === id)
  const { data: listings = [], loading } = useData("listings", () => getListings())
  const [open, setOpen] = useState<"rename" | "delete" | "add" | null>(null)
  const toast = useToast()
  if (!project)
    return (
      <Page title={tr("Project not found")}>
        <Empty title={tr("This project isn't here")} text={tr("It may have been deleted.")} action={<LinkButton href="/projects">{tr("All projects")}</LinkButton>} />
      </Page>
    )
  const setItems = (items: ItemRef[]) => update((st) => ({ projects: st.projects.map((p) => (p.id === id ? { ...p, items } : p)) }))
  const same = (a: ItemRef, b: ItemRef) => a.kind === b.kind && a.id === b.id
  const options: ItemRef[] = [
    ...s.reports.map((r) => ({ kind: "report" as const, id: r.id })),
    ...s.savedAreas.map((place) => ({ kind: "area" as const, id: place.id, place })),
    ...listings.filter((l) => s.savedProperties.includes(l.id)).map((l) => ({ kind: "property" as const, id: l.id })),
  ].filter((o) => !project.items.some((i) => same(i, o)))

  return (
    <Page
      title={project.name}
      text={tr("Created {0}", dateLabel(project.created))}
      action={
        <div className="flex flex-wrap gap-1.5">
          <Button onClick={() => setOpen("add")}>{tr("Add items")}</Button>
          <Button variant="outline" onClick={() => setOpen("rename")}>
            <LuPencil className="size-4" />
            {tr("Rename")}
          </Button>
          <Button variant="ghost" onClick={() => setOpen("delete")}>
            <LuTrash2 className="size-4" />
            {tr("Delete")}
          </Button>
        </div>
      }
    >
      <LinkButton variant="ghost" className="mb-3 -ml-4" href="/projects">
        <LuArrowLeft className="size-4" />
        {tr("All projects")}
      </LinkButton>
      {project.items.length ? (
        <Panel className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {project.items.map((i) => {
              const info = itemInfo(i, s, listings, go)
              return (
                <li key={i.kind + i.id} className="flex items-center gap-2 px-4 sm:px-6">
                  <button
                    type="button"
                    onClick={info?.open}
                    disabled={!info}
                    className="min-h-16 flex-1 py-3 text-left hover:[&_strong]:text-link"
                  >
                    <strong className="font-semibold text-ink">{info?.title ?? (loading ? "..." : tr("Removed item"))}</strong>
                    <span className="block text-sm text-muted">{info?.detail ?? (loading ? "" : tr("This item was deleted"))}</span>
                  </button>
                  <Button
                    variant="icon"
                    aria-label={tr("Remove {0}", info?.title ?? "item")}
                    onClick={() => setItems(project.items.filter((x) => !same(x, i)))}
                  >
                    <LuX className="size-4.5" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </Panel>
      ) : (
        <Empty title={tr("Nothing here yet")} text={tr("Add a report, a saved area or a saved property.")} />
      )}
      {open === "rename" && <NameDialog project={project} onClose={() => setOpen(null)} />}
      {open === "delete" && (
        <ConfirmDialog
          title={tr("Delete this project?")}
          text={tr("“{0}” will be removed. Its reports and properties stay where they are.", project.name)}
          action={tr("Delete project")}
          onClose={() => setOpen(null)}
          onConfirm={() => {
            update((st) => ({ projects: st.projects.filter((p) => p.id !== id) }))
            toast(tr("Project deleted."))
            go("/projects")
          }}
        />
      )}
      {open === "add" && (
        <Dialog title={tr("Add items")} onClose={() => setOpen(null)}>
          {options.length ? (
            <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto">
              {options.map((o) => {
                const info = itemInfo(o, s, listings, go)!
                return (
                  <li key={o.kind + o.id} className="flex items-center justify-between gap-4 py-2.5">
                    <span>
                      <span className="font-medium text-ink">{info.title}</span>
                      <span className="block text-xs text-muted">{info.detail}</span>
                    </span>
                    <Button variant="outline" className="min-h-9 px-3 text-sm" onClick={() => setItems([...project.items, o])}>
                      {tr("Add")}
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              {tr("Everything you've saved is already here. Save more reports, areas or properties to add them.")}
            </p>
          )}
        </Dialog>
      )}
    </Page>
  )
}
