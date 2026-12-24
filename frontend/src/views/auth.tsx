"use client"

import { PreferencesMenu } from "@/components/ui/preferences-menu"
import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { FcGoogle } from "react-icons/fc"
import { LuArrowLeft, LuLoaderCircle } from "react-icons/lu"
import { textLink } from "@/components/app/parts"
import MapPreview from "@/components/home/map-preview"
import { Logo } from "@/components/home/navbar"
import { Button, LinkButton } from "@/components/ui/button"
import { roleOptions, type OwnRole } from "@/components/app/role-picker"
import { Choice, Input } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { useGo } from "@/lib/routes"
import { ApiError, getSignInOptions, setRole, signIn, signUp, startGoogle, useData } from "@/lib/api"
import { hasCode, NO_CODE } from "@/lib/safe"
import { refreshSession, safeNext } from "@/lib/session"

type Change = { target: { value: string } }
const validEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v)

function Frame({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-bg text-ink lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <PreferencesMenu className="ml-auto mr-2" />
          <LinkButton variant="ghost" href="/">
            <LuArrowLeft className="size-4" />
            <span className="sr-only sm:not-sr-only">{tr("Home")}</span>
          </LinkButton>
        </div>
        <main className="m-auto w-full max-w-sm py-12">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 mb-8 text-muted">{text}</p>
          {children}
        </main>
      </div>

      <div
        className="relative hidden flex-col justify-center overflow-hidden border-l border-line bg-deep p-12 on-navy lg:flex xl:p-16"
        aria-hidden="true"
      >
        <div className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(60%_60%_at_80%_20%,color-mix(in_oklab,var(--blue)_100%,transparent),transparent)]" />
        <div className="relative mx-auto w-full max-w-lg">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs font-medium text-muted">
            <span className="size-1.5 rounded-full bg-acc" />
            {tr("Location intelligence for Cambodia")}
          </p>
          <h2 className="mb-6 text-2xl font-extrabold tracking-tight text-ink">
            {tr("One clear score for any location in Phnom Penh.")}
          </h2>
          <MapPreview />
        </div>
      </div>
    </div>
  )
}

/** Where to go after signing in, such as /my-properties/new. */
const nextPage = () => safeNext(new URLSearchParams(window.location.search).get("next"))
/** Keeps that page when someone switches between signing in and signing up. */
const useQuery = () => {
  const params = new URLSearchParams(useSyncExternalStore(() => () => {}, () => window.location.search, () => ""))
  const next = params.get("next")
  return { query: next ? `?next=${encodeURIComponent(next)}` : "", error: params.get("error"), fromGoogle: params.has("google") }
}
const problem = (e: unknown) => tr(e instanceof ApiError ? (e.status === 429 ? "Too many tries. Please wait a few minutes." : e.message) : "Something went wrong. Please try again.")

const FormError = ({ children }: { children: string }) => (
  <p role="alert" className="rounded-lg border border-acc px-4 py-3 text-sm font-medium empty:hidden">{children}</p>
)

const Note = ({ children }: { children: string }) => (
  <p className="mt-6 rounded-lg border border-line bg-panel px-4 py-3 text-xs leading-relaxed text-muted">{children}</p>
)

/** The reason Google sign-in stopped, which the server adds to the address of the sign-in page. */
function googleProblem(error: string | null) {
  if (!error) return ""
  if (error === "access_denied") return tr("Google sign-in was cancelled.")
  if (error === "account_not_linked") return tr("This email already has a Domroy account. Please sign in with your password.")
  return tr("Google sign-in didn't work. Please try again.")
}

/** The account type chosen on the sign-up page, kept in this tab while the person is at Google. */
const ROLE_KEY = "domroy-google-role"

/** Shows nothing when Google sign-in is not set up on the server. */
function GoogleButton({ role = "user", disabled, onError }: { role?: OwnRole; disabled: boolean; onError: (text: string) => void }) {
  const { data } = useData("sign-in-options", getSignInOptions)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    /* The Back button can bring this page back exactly as it was left. */
    const ready = () => setBusy(false)
    window.addEventListener("pageshow", ready)
    return () => window.removeEventListener("pageshow", ready)
  }, [])
  if (!data?.google) return null
  const start = async () => {
    setBusy(true)
    onError("")
    const next = nextPage()
    const query = `next=${encodeURIComponent(next)}`
    try {
      if (role !== "user") sessionStorage.setItem(ROLE_KEY, role)
      window.location.assign(await startGoogle({
        callbackURL: next,
        newUserCallbackURL: role === "user" ? undefined : `/sign-up?google=1&${query}`,
        errorCallbackURL: `/sign-in?${query}`,
      }))
    } catch (e) {
      onError(problem(e))
      setBusy(false)
    }
  }
  return (
    <div className="mt-4 grid gap-4">
      <p className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{tr("or")}</p>
      <Button variant="outline" disabled={busy || disabled} onClick={start}>
        {busy ? <LuLoaderCircle className="size-4.5 animate-spin" /> : <FcGoogle className="size-4.5" aria-hidden />}
        {tr("Continue with Google")}
      </Button>
    </div>
  )
}

export function SignIn() {
  const go = useGo()
  const [form, setForm] = useState({ email: "", password: "" })
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [busy, setBusy] = useState(false)
  /* null: nothing tried on this visit yet, so a problem from Google still shows. */
  const [failed, setFailed] = useState<string | null>(null)
  const { query, error } = useQuery()
  const toast = useToast()
  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const next = {
      email: validEmail(form.email) ? undefined : tr("Enter an email like name@example.com"),
      password: form.password ? undefined : tr("Enter your password"),
    }
    setErrors(next)
    if (next.email || next.password) return
    setBusy(true)
    setFailed("")
    try {
      await signIn(form.email.trim(), form.password)
      await refreshSession()
      toast(tr("You're signed in."))
      go(nextPage())
    } catch (e) {
      setFailed(problem(e))
      setBusy(false)
    }
  }
  return (
    <Frame title={tr("Sign in")} text={tr("Get back to your listings.")}>
      <form noValidate onSubmit={submit} className="grid gap-4">
        <Input label={tr("Email")} type="email" autoComplete="email" value={form.email} error={errors.email} onChange={(e: Change) => setForm({ ...form, email: e.target.value })} />
        <Input label={tr("Password")} type="password" autoComplete="current-password" value={form.password} error={errors.password} onChange={(e: Change) => setForm({ ...form, password: e.target.value })} />
        <Link href="/forgot-password" className={`${textLink} justify-self-end text-sm`}>{tr("Forgot password?")}</Link>
        <FormError>{failed ?? googleProblem(error)}</FormError>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <>
              <LuLoaderCircle className="size-4.5 animate-spin" />
              {tr("Signing in...")}
            </>
          ) : (
            tr("Sign In")
          )}
        </Button>
      </form>
      <GoogleButton disabled={busy} onError={setFailed} />
      <p className="mt-6 text-sm text-muted">
        {tr("New to Domroy?")}{" "}<Link href={`/sign-up${query}`} className={textLink}>{tr("Create an account")}</Link>
      </p>
      <Note>{tr("You only need an account to add listings. The map and the marketplace are open to everyone.")}</Note>
    </Frame>
  )
}

export function SignUp() {
  const go = useGo()
  const [form, setForm] = useState({ name: "", email: "", password: "" })
  const [role, setRoleChoice] = useState<OwnRole>("user")
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState("")
  const { query, fromGoogle } = useQuery()
  const router = useRouter()
  const toast = useToast()
  /* Someone new comes back from Google here, to save the account type they chose before. */
  useEffect(() => {
    if (!fromGoogle) return
    const finish = async () => {
      const chosen = roleOptions().find((o) => o.value === sessionStorage.getItem(ROLE_KEY))?.value
      sessionStorage.removeItem(ROLE_KEY)
      try { if (chosen) await setRole(chosen) } catch { toast(tr("Your account is ready. Please choose your account type in Settings.")) }
      await refreshSession()
      router.replace(nextPage())
    }
    void finish()
  }, [fromGoogle, router, toast])
  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const next = {
      name: !form.name.trim() ? tr("Enter your name") : hasCode(form.name) ? tr(NO_CODE) : undefined,
      email: validEmail(form.email) ? undefined : tr("Enter an email like name@example.com"),
      password: form.password.length >= 15 ? undefined : tr("Use at least 15 characters"),
    }
    setErrors(next)
    if (next.name || next.email || next.password) return
    setBusy(true)
    setFailed("")
    try {
      await signUp(form.name.trim(), form.email.trim(), form.password)
    } catch (e) {
      setFailed(problem(e))
      setBusy(false)
      return
    }
    /* The account exists now. If only the type can't be saved, people can still choose it in Settings. */
    try { if (role !== "user") await setRole(role) } catch { toast(tr("Your account is ready. Please choose your account type in Settings.")) }
    await refreshSession()
    toast(tr("Welcome, {0}.", form.name.trim()))
    go(nextPage())
  }
  return (
    <Frame title={tr("Create your account")} text={tr("Then pick an area and see how it scores.")}>
      <form noValidate onSubmit={submit} className="grid gap-4">
        <Input label={tr("Name")} autoComplete="name" maxLength={80} value={form.name} error={errors.name} onChange={(e: Change) => setForm({ ...form, name: e.target.value })} />
        <Input label={tr("Email")} type="email" autoComplete="email" value={form.email} error={errors.email} onChange={(e: Change) => setForm({ ...form, email: e.target.value })} />
        <Input label={tr("Password")} type="password" autoComplete="new-password" hint={tr("At least 15 characters. A short sentence is easy to remember.")} value={form.password} error={errors.password} onChange={(e: Change) => setForm({ ...form, password: e.target.value })} />
        <div>
          <Choice label={tr("I am")} value={role} onChange={setRoleChoice} options={roleOptions()} />
          <p className="mt-2 text-xs text-muted">{tr("Landlords and brokers can add listings. You can change this later.")}</p>
        </div>
        <FormError>{failed}</FormError>
        <Button type="submit" disabled={busy || fromGoogle} className="mt-2">
          {busy || fromGoogle ? (
            <>
              <LuLoaderCircle className="size-4.5 animate-spin" />
              {tr("Creating account...")}
            </>
          ) : (
            tr("Create account")
          )}
        </Button>
      </form>
      <GoogleButton role={role} disabled={busy || fromGoogle} onError={setFailed} />
      <p className="mt-6 text-sm text-muted">
        {tr("Already have an account?")}{" "}<Link href={`/sign-in${query}`} className={textLink}>{tr("Sign in")}</Link>
      </p>
      <Note>{tr("You only need an account to add listings. The map and the marketplace are open to everyone.")}</Note>
    </Frame>
  )
}

/** There is no email service yet, so this page says what to do and never pretends to send something. */
export function ForgotPassword() {
  return (
    <Frame title={tr("Reset your password")} text={tr("Domroy can't send emails yet.")}>
      <p className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">{tr("Please make a new account with another email, or ask the Domroy team for help. The map works without an account.")}</p>
      <p className="mt-6 text-sm">
        <Link href="/sign-in" className={textLink}>{tr("Back to sign in")}</Link>
      </p>
    </Frame>
  )
}
