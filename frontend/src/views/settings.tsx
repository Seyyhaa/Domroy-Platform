"use client"

import { useState } from "react"
import { Page, Panel } from "@/components/app/parts"
import { RolePicker } from "@/components/app/role-picker"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/dialog"
import { Check, Choice, Input } from "@/components/ui/form"
import { LanguageToggle } from "@/components/ui/language-toggle"
import { useToast } from "@/components/ui/toast"
import { ApiError, changeName, type User } from "@/lib/api"
import { hasCode, NO_CODE } from "@/lib/safe"
import { tr } from "@/lib/i18n"
import { refreshSession, signOut, useSession } from "@/lib/session"
import { resetAll, update, useStore } from "@/lib/store"

function Profile({ user }: { user: User }) {
  const toast = useToast()
  const [name, setName] = useState(user.name)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!name.trim()) return setError(tr("Enter your name"))
    if (hasCode(name)) return setError(tr(NO_CODE))
    setBusy(true)
    try { await changeName(name.trim()); await refreshSession(); toast(tr("Profile saved.")) }
    catch (e) { toast(tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.")) }
    setBusy(false)
  }
  return (
    <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <Input label={tr("Name")} maxLength={80} value={name} error={error} onChange={(e: { target: { value: string } }) => { setName(e.target.value); setError(undefined) }} />
      <Input label={tr("Email")} type="email" readOnly value={user.email} hint={tr("The email can't be changed yet.")} />
      {user.role === "admin" ? <p>{tr("This is an admin account.")}</p> : <RolePicker user={user} />}
      <Button type="submit" disabled={busy} className="w-fit">{tr("Save profile")}</Button>
    </form>
  )
}

export function Settings() {
  const user = useSession()
  const { theme, notifications } = useStore()
  const [clearing, setClearing] = useState(false)
  const toast = useToast()
  return (
    <Page title={tr("Settings")} text={tr("Changes are kept in this browser.")}>
      <div className="grid max-w-2xl gap-4">
        <Panel title={tr("Profile")}>
          {user ? (
            <Profile key={user.id} user={user} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-muted">{tr("You're using Domroy as a guest.")}</p>
              <LinkButton href="/sign-in?next=/settings">{tr("Sign In")}</LinkButton>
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
                onClick={() => signOut().then(() => toast(tr("You're signed out.")), () => toast(tr("Signing out didn't work. Please try again.")))}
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
          text={tr("Your reports, projects and saved items in this browser will be deleted. Your account and listings stay. This can't be undone.")}
          action={tr("Clear data")}
          onClose={() => setClearing(false)}
          onConfirm={() => {
            resetAll()
            toast(tr("Your data was cleared."))
          }}
        />
      )}
    </Page>
  )
}
