"use client"

import { Page, Panel } from "@/components/app/parts"
import { RolePicker } from "@/components/app/role-picker"
import { Button, LinkButton } from "@/components/ui/button"
import { Choice } from "@/components/ui/form"
import { LanguageToggle } from "@/components/ui/language-toggle"
import { useToast } from "@/components/ui/toast"
import { tr } from "@/lib/i18n"
import { signOut, useSession } from "@/lib/session"
import { update, useStore } from "@/lib/store"

export function Settings() {
  const user = useSession()
  const { theme } = useStore()
  const toast = useToast()
  return (
    <Page sample={false} title={tr("Settings")}>
      <div className="grid max-w-2xl gap-4">
        <Panel title={tr("Account")}>
          {user ? (
            <div className="grid gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div><p className="font-semibold">{user.name}</p><p className="text-sm text-muted">{user.email}</p></div>
                <Button variant="outline" onClick={() => signOut().then(() => toast(tr("You're signed out.")), () => toast(tr("Signing out didn't work. Please try again.")))}>{tr("Sign out")}</Button>
              </div>
              {user.role === "admin" ? <p>{tr("This is an admin account.")}</p> : <RolePicker user={user} />}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-muted">{tr("You don't need an account to use the map.")}</p>
              <LinkButton href="/sign-in?next=/settings">{tr("Sign In")}</LinkButton>
            </div>
          )}
        </Panel>
        <Panel title={tr("Language and theme")}>
          <div className="grid gap-6">
            <LanguageToggle text="full" />
            <Choice label={tr("Theme")} value={theme} onChange={(v) => update({ theme: v })} options={[{ value: "system", label: tr("Same as device") }, { value: "light", label: tr("Light") }, { value: "dark", label: tr("Dark") }]} />
          </div>
        </Panel>
      </div>
    </Page>
  )
}
