"use client"

import { LanguageToggle } from "@/components/ui/language-toggle"
import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useState } from "react"
import { LuArrowLeft, LuPencil, LuTrash2, LuX } from "react-icons/lu"
import { AssistantChat } from "@/components/app/assistant"
import { Empty, Page, Panel, textLink } from "@/components/app/parts"
import { ArrowRightIcon, BuildingIcon, FileIcon, FolderIcon, PinIcon } from "@/components/home/icons"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog, Dialog } from "@/components/ui/dialog"
import { Check, Choice, Input } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { analyze, areaById, categoryById, localName, placeOf, priceOf, radiusLabel, reportTitle } from "@/data/engine"
import { useGo } from "@/lib/routes"
import { setSignedIn } from "@/lib/session"
import { allListings, dateLabel, getState, newId, placeName, resetAll, selectPlace, today, toggleSavedArea, update, useStore, type ItemRef, type Project, type State } from "@/lib/store"
import { pushSaved, removeListing } from "@/lib/sync"

type Change = { target: { value: string } }

export function AssistantPage() {
  return (
    <Page
      title={tr("AI Assistant")}
      text={tr("Ask about a location in plain words. This demo answers from sample data with fixed rules, not a live AI.")}
    >
      <div className="h-[max(480px,calc(100dvh-280px))] overflow-hidden rounded-lg border border-line bg-bg">
        <AssistantChat className="h-full" />
      </div>
    </Page>
  )
}

export function Overview() {
  const go = useGo()
  const s = useStore()
  const { user, recent, savedAreas, reports, projects, category, language, savedProperties } = s
  const row =
    "flex min-h-14 w-full items-center justify-between gap-4 border-t border-line py-2.5 text-left transition-colors hover:text-link"
  const properties = allListings(s).filter((l) => savedProperties.includes(l.id))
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
                      const a = r.placeId ? areaById(r.placeId) : undefined
                      const kept = savedAreas.find((p) => p.id === r.placeId)
                      if (a) selectPlace(placeOf(a))
                      else if (kept) selectPlace(kept)
                      else if (r.placeId?.startsWith("at-")) {
                        const [, x, y] = r.placeId.split("-").map(Number)
                        selectPlace({ id: r.placeId, name: r.label, x, y, radius: 1000 })
                      }
                      go(r.route)
                    }}
                  >
                    <strong className="font-medium text-ink">{localName({ name: r.label })}</strong>
                    <span className="rounded-md bg-panel px-2.5 py-0.5 text-xs font-medium text-muted">
                      {r.placeId ? tr("Location") : tr("Property")}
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
              {savedAreas.map((p) => (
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
                      title={tr("Score for a {0}", categoryById(category).one)}
                    >
                      {analyze(p, category).score}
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
              {reports.slice(0, 4).map((r) => (
                <li key={r.id}>
                  <Link href={`/reports/${r.id}`} className={row}>
                    <span>
                      <strong className="font-medium text-ink">{reportTitle(r)}</strong>
                      <span className="block text-xs text-muted">
                        {tr(r.status)} · {dateLabel(r.created)}
                      </span>
                    </span>
                    <span className="grid size-9 place-items-center rounded-md bg-panel font-heading text-sm font-bold text-ink">
                      {analyze(r.place, r.category, r.budget).score}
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
                    <strong className="font-medium text-ink">{tr(l.title)}</strong>
                    <span className="font-heading text-sm font-bold text-ink">{priceOf(l).price}</span>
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

const itemInfo = (i: ItemRef, s: State, go: (path: string) => void) => {
  if (i.kind === "report") {
    const r = s.reports.find((x) => x.id === i.id)
    return r && { title: reportTitle(r), detail: tr("Report · {0}", dateLabel(r.created)), open: () => go(`/reports/${r.id}`) }
  }
  if (i.kind === "property") {
    const l = allListings(s).find((x) => x.id === i.id)
    return l && { title: tr(l.title), detail: tr("Property · {0} {1}", priceOf(l).price, priceOf(l).per), open: () => go(`/marketplace/${l.id}`) }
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
  const [open, setOpen] = useState<"rename" | "delete" | "add" | null>(null)
  const toast = useToast()
  if (!project)
    return (
      <Page sample={false} title={tr("Project not found")}>
        <Empty title={tr("This project isn't here")} text={tr("It may have been deleted.")} action={<LinkButton href="/projects">{tr("All projects")}</LinkButton>} />
      </Page>
    )
  const setItems = (items: ItemRef[]) => update((st) => ({ projects: st.projects.map((p) => (p.id === id ? { ...p, items } : p)) }))
  const same = (a: ItemRef, b: ItemRef) => a.kind === b.kind && a.id === b.id
  const options: ItemRef[] = [
    ...s.reports.map((r) => ({ kind: "report" as const, id: r.id })),
    ...s.savedAreas.map((place) => ({ kind: "area" as const, id: place.id, place })),
    ...allListings(s).filter((l) => s.savedProperties.includes(l.id)).map((l) => ({ kind: "property" as const, id: l.id })),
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
              const info = itemInfo(i, s, go)
              return (
                <li key={i.kind + i.id} className="flex items-center gap-2 px-4 sm:px-6">
                  <button
                    type="button"
                    onClick={info?.open}
                    disabled={!info}
                    className="min-h-16 flex-1 py-3 text-left hover:[&_strong]:text-link"
                  >
                    <strong className="font-semibold text-ink">{info?.title ?? tr("Removed item")}</strong>
                    <span className="block text-sm text-muted">{info?.detail ?? tr("This item was deleted")}</span>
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
                const info = itemInfo(o, s, go)!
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

export function Account() {
  const go = useGo()
  const { user, theme, notifications } = useStore()
  const [form, setForm] = useState({ name: user?.name ?? "", email: user?.email ?? "" })
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})
  const [clearing, setClearing] = useState(false)
  const toast = useToast()
  return (
    <Page sample={false} title={tr("Settings")} text={tr("Changes are kept in this browser.")}>
      <div className="grid max-w-2xl gap-4">
        <Panel title={tr("Profile")}>
          {user ? (
            <form
              noValidate
              className="grid gap-4"
              onSubmit={(e: { preventDefault: () => void }) => {
                e.preventDefault()
                const next = {
                  name: form.name.trim() ? undefined : tr("Enter your name"),
                  email: /^\S+@\S+\.\S+$/.test(form.email) ? undefined : tr("Enter an email like name@example.com"),
                }
                setErrors(next)
                if (!next.name && !next.email) {
                  update({ user: { name: form.name.trim(), email: form.email } })
                  toast(tr("Profile saved."))
                }
              }}
            >
              <Input label={tr("Name")} value={form.name} error={errors.name} onChange={(e: Change) => setForm({ ...form, name: e.target.value })} />
              <Input label={tr("Email")} type="email" value={form.email} error={errors.email} onChange={(e: Change) => setForm({ ...form, email: e.target.value })} />
              <Button type="submit" className="w-fit">{tr("Save profile")}</Button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-muted">{tr("You're using Domroy as a guest.")}</p>
              <LinkButton href="/sign-in">{tr("Sign In")}</LinkButton>
            </div>
          )}
        </Panel>
        <Panel title={tr("Language and theme")}>
          <div className="grid gap-6">
            <div>
              <p className="mb-1 text-[15px] font-medium">{tr("Language")}</p>
              <LanguageToggle />
            </div>
            <Choice
              label={tr("Theme")}
              value={theme}
              onChange={(v) => update({ theme: v })}
              options={[
                { value: "system", label: tr("Same as device") },
                { value: "light", label: tr("Light") },
                { value: "dark", label: tr("Dark") },
              ]}
            />
          </div>
        </Panel>
        <Panel title={tr("Notifications")}>
          <div className="divide-y divide-line">
            {([
              ["reports", tr("Report updates"), tr("When data in a saved report changes")],
              ["listings", tr("New properties"), tr("When a property is listed in a saved area")],
              ["tips", tr("Tips"), tr("Short guides to using Domroy")],
            ] as const).map(([k, label, hint]) => (
              <Check key={k} label={label} hint={hint} checked={notifications[k]} onChange={(v) => update({ notifications: { ...notifications, [k]: v } })} />
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">{tr("Your choices are saved, but this demo doesn't send notifications.")}</p>
        </Panel>
        <Panel title={tr("Account")}>
          <div className="flex flex-wrap gap-2">
            {user && (
              <Button
                variant="outline"
                onClick={() => {
                  setSignedIn(false)
                  toast(tr("You're signed out."))
                  go("/")
                }}
              >
                {tr("Sign out")}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setClearing(true)}>
              {tr("Clear my data")}
            </Button>
          </div>
        </Panel>
      </div>
      {clearing && (
        <ConfirmDialog
          title={tr("Clear your data?")}
          text={tr("Your reports, projects, saved items, listings and chat in this browser will go back to the sample set. This can't be undone.")}
          action={tr("Clear data")}
          onClose={() => setClearing(false)}
          onConfirm={() => {
            const { myListings, savedProperties } = getState()
            resetAll()
            myListings.forEach((l) => void removeListing(l.id))
            savedProperties.forEach((id) => void pushSaved(id, false))
            toast(tr("Your data was cleared."))
          }}
        />
      )}
    </Page>
  )
}
