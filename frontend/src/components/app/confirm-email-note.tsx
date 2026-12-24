import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { ApiError, sendConfirmEmail, type User } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { refreshSession } from "@/lib/session"

/** For someone who hasn't opened the link in our email yet. */
export function ConfirmEmailNote({ user }: { user: User }) {
  const [note, setNote] = useState<string>()
  const [busy, setBusy] = useState(false)
  /* The link opens in another tab. Coming back to this one is enough to continue. */
  useEffect(() => {
    const check = () => void refreshSession()
    window.addEventListener("focus", check)
    return () => window.removeEventListener("focus", check)
  }, [])
  const send = async () => {
    setBusy(true)
    try { await sendConfirmEmail(user.email); setNote("Sent. Please check your inbox and your spam folder.") }
    catch (e) { setNote(e instanceof ApiError && e.status === 429 ? "Too many tries. Please wait a few minutes." : "Something went wrong. Please try again.") }
    setBusy(false)
  }
  return (
    <div className="grid gap-3 rounded-lg border border-line bg-panel px-4 py-3 text-sm">
      <p>{tr("Please confirm your email before you add a listing. We sent a link to {0}.", user.email)}</p>
      <Button type="button" variant="outline" disabled={busy} className="w-fit" onClick={() => void send()}>{tr("Send the link again")}</Button>
      {note && <p role="status">{tr(note)}</p>}
    </div>
  )
}
