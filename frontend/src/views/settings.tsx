"use client"

import { useState } from "react"
import { ConfirmEmailNote } from "@/components/app/confirm-email-note"
import { Page, Panel } from "@/components/app/parts"
import { RolePicker } from "@/components/app/role-picker"
import { Button, LinkButton } from "@/components/ui/button"
import { ConfirmDialog, Dialog } from "@/components/ui/dialog"
import { Check, Choice, Input } from "@/components/ui/form"
import { LanguageToggle } from "@/components/ui/language-toggle"
import { useToast } from "@/components/ui/toast"
import { ApiError, changeName, deleteAccount, type User } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { refreshSession, setSession, signOut, useHasPassword, useSendsEmail, useSession } from "@/lib/session"
import { resetAll, update, useStore } from "@/lib/store"
import { clearThida } from "@/lib/thida-chat"
import { forgetDraft } from "./listings"

function Profile({ user }: { user: User }) {
  const toast = useToast()
  const sendsEmail = useSendsEmail()
  const [name, setName] = useState(user.name)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!name.trim()) return setError(tr("Enter your name"))
    setBusy(true)
    try { await changeName(name.trim()); await refreshSession(); toast(tr("Profile saved.")) }
    catch (e) { toast(tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.")) }
    setBusy(false)
  }
  return (
    <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <Input label={tr("Name")} value={name} error={error} onChange={(e: { target: { value: string } }) => { setName(e.target.value); setError(undefined) }} />
      <Input label={tr("Email")} type="email" readOnly value={user.email} hint={tr("The email can't be changed yet.")} />
      {sendsEmail && !user.email_confirmed && <ConfirmEmailNote user={user} />}
      {user.role === "admin" ? <p>{tr("This is an admin account.")}</p> : <RolePicker user={user} />}
      <Button type="submit" disabled={busy} className="w-fit">{tr("Save profile")}</Button>
    </form>
  )
}

/** Asks for the password, or a new Google sign-in, so nobody else can do this on a computer where someone is still signed in. */
function DeleteAccount({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const hasPassword = useHasPassword()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const remove = async () => {
    if (hasPassword && !password) return setError(tr("Enter your password."))
    setBusy(true)
    try { await deleteAccount(hasPassword ? password : undefined) } catch (e) {
      setError(tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again."))
      setBusy(false)
      return
    }
    resetAll(); clearThida(); forgetDraft()
    setSession(null)
    toast(tr("Your account was deleted."))
    onClose()
  }
  return (
    <Dialog title={tr("Delete your account?")} onClose={onClose}>
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void remove() }}>
        <p className="leading-relaxed text-muted">{tr("Your account, listings, photos and alerts will be deleted for good, and so will your saved items in this browser. This can't be undone.")}</p>
        {hasPassword ? <Input label={tr("Password")} type="password" autoComplete="current-password" value={password} error={error} onChange={(e: { target: { value: string } }) => { setPassword(e.target.value); setError(undefined) }} /> : error && <p role="alert" className="text-sm font-medium">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>{tr("Cancel")}</Button>
          <Button type="submit" variant="danger" disabled={busy}>{tr("Delete account")}</Button>
        </div>
      </form>
    </Dialog>
  )
}

export function Settings() {
  const user = useSession()
  const { theme, notifications } = useStore()
  const [clearing, setClearing] = useState(false)
  const [deleting, setDeleting] = useState(false)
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
            {user && <Button variant="ghost" onClick={() => setDeleting(true)}>{tr("Delete account")}</Button>}
          </div>
        </Panel>
      </div>
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} />}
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
