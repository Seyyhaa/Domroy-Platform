import { useState } from "react"
import { Choice } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { ApiError, setRole, type Role, type User } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { setSession } from "@/lib/session"

export type OwnRole = Exclude<Role, "admin">
export const roleOptions = () => [
  { value: "user" as const, label: tr("Looking for a place") },
  { value: "landlord" as const, label: tr("Landlord") },
  { value: "broker" as const, label: tr("Broker") },
]

/** People describe themselves here. The app never treats it as proof. */
export function RolePicker({ user }: { user: User }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const change = async (role: OwnRole) => {
    if (busy || role === user.role) return
    setBusy(true)
    try { setSession(await setRole(role)); toast(tr("Account type saved.")) }
    catch (e) { toast(tr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.")) }
    setBusy(false)
  }
  return (
    <div>
      <Choice label={tr("Account type")} value={user.role} onChange={(r) => { if (r !== "admin") void change(r) }} options={roleOptions()} />
      <p className="mt-2 text-sm text-muted">{tr("Landlords and brokers can add listings.")}</p>
    </div>
  )
}
