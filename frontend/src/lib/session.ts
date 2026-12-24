import { useEffect, useSyncExternalStore } from "react"
import { getMe, signOut as endSession, type User } from "./api"

/** undefined: not known yet. null: a visitor without an account. */
type Session = User | null | undefined
let session: Session
let sendsEmail: boolean | undefined
/** False for someone who only signs in with Google. */
let hasPassword = true
let asked = false
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export function setSession(user: User | null) {
  session = user
  listeners.forEach((fn) => fn())
}

/** Asks the server who is signed in. If it can't answer, the person stays a visitor. */
export async function refreshSession() {
  asked = true
  try { const me = await getMe(); sendsEmail = me.sends_email; hasPassword = me.has_password; setSession(me.user) } catch { asked = false; sendsEmail ??= true; setSession(null) }
}

export function useSession(): Session {
  const current = useSyncExternalStore(subscribe, () => session, () => undefined)
  useEffect(() => { if (!asked) void refreshSession() }, [])
  return current
}

/** Whether the server can send email. undefined: not known yet. If it doesn't answer, we try anyway. Use it together with useSession. */
export const useSendsEmail = () => useSyncExternalStore(subscribe, () => sendsEmail, () => undefined)

export const useHasPassword = () => useSyncExternalStore(subscribe, () => hasPassword, () => true)

export async function signOut() {
  await endSession()
  setSession(null)
}

export const canPost = (user: Session) => user?.role === "landlord" || user?.role === "broker" || user?.role === "admin"

/** Only pages of this website, so a link can't send people somewhere else after signing in. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : "/explore")
