/**
 * Shows our API once that this browser belongs to a person, with Cloudflare Turnstile. The API answers with a cookie
 * for 12 hours (backend/src/middleware/person.ts). Most people see nothing, and some get one box to tick.
 */
type Turnstile = { render: (box: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void }
declare global { interface Window { turnstile?: Turnstile } }

const KEY = "domroy-person"
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
let until = 0
let running: Promise<void> | undefined
let started = 0
let failed = false

const known = () => { try { return Math.max(until, Number(localStorage.getItem(KEY)) || 0) > Date.now() } catch { return until > Date.now() } }
const remember = (hours: number) => {
  /* A little shorter than the cookie, so the page never trusts one that just ended. */
  until = Date.now() + (hours - 0.5) * 3_600_000
  try { localStorage.setItem(KEY, String(until)) } catch { /* only for this page then */ }
}

/**
 * Never fails: without the check people can still look at the map, and the API explains what is missing.
 * Looking waits a few seconds, and only once in a visit. "must" is for requests that the API refuses without the check.
 */
export async function checkPerson({ must, again = false }: { must: boolean; again?: boolean }) {
  if (typeof window === "undefined" || (!again && (known() || (!must && failed)))) return
  if (!running) {
    started = Date.now()
    running = check().then(() => { failed = false }, () => { failed = true }).finally(() => { running = undefined })
  }
  const wait = must ? 60_000 : started + 6000 - Date.now()
  await Promise.race([running, new Promise((done) => setTimeout(done, wait))])
}

async function check() {
  const now = await (await fetch("/api/person", { signal: AbortSignal.timeout(20_000) })).json() as { person: boolean; hours: number; site_key: string | null }
  if (now.person && now.hours > 1) return remember(now.hours)
  const token = now.site_key ? await solve(now.site_key) : undefined
  const res = await fetch("/api/person", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error("The check did not pass")
  remember((await res.json() as { hours: number }).hours)
}

async function solve(sitekey: string) {
  if (!window.turnstile) await new Promise<void>((loaded, failed) => {
    const script = Object.assign(document.createElement("script"), { src: SCRIPT, async: true, onload: () => loaded(), onerror: () => { script.remove(); failed(new Error("Turnstile did not load")) } })
    document.head.append(script)
  })
  const { turnstile } = window
  if (!turnstile) throw new Error("Turnstile did not start")
  const box = document.createElement("div")
  box.className = "fixed inset-x-0 bottom-6 z-[1000] mx-auto w-fit"
  document.body.append(box)
  let id: string | undefined
  try {
    return await new Promise<string>((solved, failed) => {
      id = turnstile.render(box, {
        sitekey, appearance: "interaction-only", callback: solved,
        "error-callback": (code: string) => { failed(new Error(code)); return true }, "timeout-callback": () => failed(new Error("timeout")),
      })
    })
  } finally {
    if (id) turnstile.remove(id)
    box.remove()
  }
}
