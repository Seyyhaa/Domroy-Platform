import { useEffect, useState } from "react"
import { Button, LinkButton } from "@/components/ui/button"
import { Choice } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { addAlert, getAlerts, getTelegramLink, removeAlert, useData, type HexProps, type Radius, type Sangkat } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { radiusName, sangkatName } from "@/lib/labels"
import { useSession } from "@/lib/session"
import { useStore } from "@/lib/store"

/** Turns a Telegram alert on or off for the open area. Shows nothing when the server has no Telegram bot. */
export function AlertControl({ hex, sangkat, type, radius }: { hex: HexProps; sangkat?: Sangkat; type: string; radius: Radius }) {
  const { language } = useStore()
  const user = useSession()
  const toast = useToast()
  const [scope, setScope] = useState<"near" | "sangkat">("near")
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [shown, setShown] = useState<Awaited<ReturnType<typeof getAlerts>>>()
  const { data, error } = useData(user === undefined ? null : `alerts-${user?.id}`, getAlerts)
  const state = shown ?? data
  const waiting = !!url && !state?.connected

  /* People press Start in Telegram and then come back to this page. */
  useEffect(() => {
    if (!waiting) return
    const refresh = () => { if (document.visibilityState === "visible") getAlerts().then(setShown, () => {}) }
    document.addEventListener("visibilitychange", refresh)
    window.addEventListener("focus", refresh)
    return () => { document.removeEventListener("visibilitychange", refresh); window.removeEventListener("focus", refresh) }
  }, [waiting])

  const signedOut = error?.status === 401
  if (!state && !signedOut) return null

  const alert = state?.alerts.find((a) => a.type === type && (scope === "sangkat"
    ? a.area.kind === "sangkat" && a.area.id === hex.sangkat_id
    : a.area.kind === "hex" && a.area.id === hex.hex_id && a.area.radius === String(radius)))
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true)
    try { await task(); setShown(await getAlerts()) } catch (e) { toast(tr(e instanceof Error ? e.message : "Something went wrong. Please try again.")) }
    setBusy(false)
  }
  const connect = async () => setUrl(await getTelegramLink())
  const turnOn = () => run(async () => {
    await addAlert(type, scope === "sangkat" ? { sangkat_id: hex.sangkat_id } : { hex_id: hex.hex_id, radius })
    if (!state?.connected) await connect()
  })

  return (
    <div className="mt-4 border-t border-line pt-4">
      <h3 className="text-sm font-bold">{tr("Tell me about new competitors")}</h3>
      <p className="mt-1 text-xs text-muted">{tr("A Telegram message when an update of the open data adds one here.")}</p>
      {signedOut ? <LinkButton variant="outline" className="mt-3" href={`/sign-in?next=${encodeURIComponent(`/explore?layer=${type}&hex=${hex.hex_id}`)}`}>{tr("Sign in for Telegram alerts")}</LinkButton> : (
        <>
          <Choice className="mt-3" label={tr("Alert area")} hideLabel value={scope} onChange={setScope} options={[{ value: "near", label: tr("Within {0}", radiusName(radius)) }, { value: "sangkat", label: sangkatName(sangkat, language) }]} />
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-live="polite">
            {!alert ? <Button variant="outline" disabled={busy} onClick={turnOn}>{tr("Alert me on Telegram")}</Button> : (
              <>
                {state?.connected ? <p className="w-full text-sm font-medium">{tr("Alert is on. Messages go to your Telegram.")}</p>
                  : url ? <><p className="w-full text-sm font-medium">{tr("Last step: open Telegram and press Start.")}</p><LinkButton variant="outline" href={url} target="_blank" rel="noreferrer">{tr("Connect Telegram")}</LinkButton></>
                  : <Button variant="outline" disabled={busy} onClick={() => run(connect)}>{tr("Connect Telegram")}</Button>}
                <Button variant="ghost" disabled={busy} onClick={() => run(() => removeAlert(alert.id))}>{tr("Turn off alert")}</Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
