import { useEffect, useState } from "react"
import { FaTelegram } from "react-icons/fa6"
import { LuBellRing, LuCheck } from "react-icons/lu"
import { Button, LinkButton } from "@/components/ui/button"
import { Choice } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { addAlert, getAlerts, getTelegramLink, removeAlert, useData, type HexProps, type Radius, type Sangkat } from "@/lib/api"
import { tr } from "@/lib/i18n"
import { radiusName, sangkatName } from "@/lib/labels"
import { useSession } from "@/lib/session"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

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

  const on = !!alert && !!state?.connected
  return (
    <section className={cn("mt-4 rounded-xl border p-4 transition-colors", on ? "border-telegram/50 bg-telegram/10" : "border-line bg-panel/60")} aria-label={tr("Competitor alerts")}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-telegram text-white" aria-hidden="true">
          {on ? <LuBellRing className="size-5" /> : <FaTelegram className="size-6" />}
        </span>
        <div className="min-w-0">
          <h4 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
            {tr("Competitor alerts")}
            {on && <span className="inline-flex items-center gap-1 rounded-full bg-telegram px-2 py-0.5 text-xs text-white"><LuCheck className="size-3" aria-hidden="true" />{tr("On")}</span>}
          </h4>
          <p className="mt-0.5 text-xs text-muted">{tr("Get a Telegram message when an update of the open data adds one here.")}</p>
        </div>
      </div>
      {signedOut ? <LinkButton variant="telegram" className="mt-4 w-full whitespace-normal" href={`/sign-in?next=${encodeURIComponent(`/explore?layer=${type}&hex=${hex.hex_id}`)}`}><FaTelegram className="size-5 shrink-0" aria-hidden="true" />{tr("Sign in for Telegram alerts")}</LinkButton> : (
        <>
          <Choice className="mt-4" label={tr("Alert area")} hideLabel value={scope} onChange={setScope} options={[{ value: "near", label: tr("Within {0}", radiusName(radius)) }, { value: "sangkat", label: sangkatName(sangkat, language) }]} />
          <div className="mt-3 grid gap-2" aria-live="polite">
            {!alert ? <Button variant="telegram" disabled={busy} onClick={turnOn}><LuBellRing className="size-5" aria-hidden="true" />{tr("Alert me on Telegram")}</Button> : (
              <>
                {state?.connected ? <p className="text-sm font-medium">{tr("Alert is on. Messages go to your Telegram.")}</p>
                  : url ? <><p className="text-sm font-medium">{tr("Last step: open Telegram and press Start.")}</p><LinkButton variant="telegram" href={url} target="_blank" rel="noreferrer"><FaTelegram className="size-5" aria-hidden="true" />{tr("Connect Telegram")}</LinkButton></>
                  : <Button variant="telegram" disabled={busy} onClick={() => run(connect)}><FaTelegram className="size-5" aria-hidden="true" />{tr("Connect Telegram")}</Button>}
                <Button variant="ghost" className="justify-self-start px-2 text-sm" disabled={busy} onClick={() => run(() => removeAlert(alert.id))}>{tr("Turn off alert")}</Button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  )
}
