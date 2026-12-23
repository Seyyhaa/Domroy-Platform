"use client"

import { LanguageToggle } from "@/components/ui/language-toggle"
import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { LuArrowLeft, LuLoaderCircle } from "react-icons/lu"
import { textLink } from "@/components/app/parts"
import MapPreview from "@/components/home/map-preview"
import { Logo } from "@/components/home/navbar"
import { Button, LinkButton } from "@/components/ui/button"
import { Input } from "@/components/ui/form"
import { useToast } from "@/components/ui/toast"
import { useGo } from "@/lib/routes"
import { setSignedIn } from "@/lib/session"
import { update } from "@/lib/store"

type Change = { target: { value: string } }
const validEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v)

function Frame({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-bg text-ink lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <LanguageToggle className="ml-auto mr-2" />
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
        className="relative hidden flex-col justify-center overflow-hidden border-l border-line bg-deep p-12 [color-scheme:dark] lg:flex xl:p-16"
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

const DemoNote = () => (
  <p className="mt-6 rounded-lg border border-line bg-panel px-4 py-3 text-xs leading-relaxed text-muted">
    {tr("This is a design demo without real accounts. Passwords are never sent or saved, so please don't use a real one.")}
  </p>
)

export function SignIn() {
  const go = useGo()
  const [form, setForm] = useState({ email: "", password: "" })
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const submit = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const next = {
      email: validEmail(form.email) ? undefined : tr("Enter an email like name@example.com"),
      password: form.password ? undefined : tr("Enter your password"),
    }
    setErrors(next)
    if (next.email || next.password) return
    setBusy(true)
    window.setTimeout(() => {
      const name = form.email.split("@")[0].replace(/[._\d]+/g, " ").trim() || tr("Guest")
      update((s) => ({
        user: s.user?.email === form.email ? s.user : { name: name[0].toUpperCase() + name.slice(1), email: form.email },
      }))
      setSignedIn(true)
      toast(tr("You're signed in."))
      go("/explore")
    }, 600)
  }
  return (
    <Frame title={tr("Sign in")} text={tr("Get back to your saved areas and reports.")}>
      <form noValidate onSubmit={submit} className="grid gap-4">
        <Input label={tr("Email")} type="email" autoComplete="email" value={form.email} error={errors.email} onChange={(e: Change) => setForm({ ...form, email: e.target.value })} />
        <Input label={tr("Password")} type="password" autoComplete="off" value={form.password} error={errors.password} onChange={(e: Change) => setForm({ ...form, password: e.target.value })} />
        <Link href="/forgot-password" className={`${textLink} justify-self-end text-sm`}>{tr("Forgot password?")}</Link>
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
      <p className="mt-6 text-sm text-muted">
        {tr("New to Domroy?")}{" "}<Link href="/sign-up" className={textLink}>{tr("Create an account")}</Link>
      </p>
      <DemoNote />
    </Frame>
  )
}

export function SignUp() {
  const go = useGo()
  const [form, setForm] = useState({ name: "", email: "", password: "" })
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({})
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const submit = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const next = {
      name: form.name.trim() ? undefined : tr("Enter your name"),
      email: validEmail(form.email) ? undefined : tr("Enter an email like name@example.com"),
      password: form.password.length >= 8 ? undefined : tr("Use at least 8 characters"),
    }
    setErrors(next)
    if (next.name || next.email || next.password) return
    setBusy(true)
    window.setTimeout(() => {
      update({ user: { name: form.name.trim(), email: form.email } })
      setSignedIn(true)
      toast(tr("Welcome, {0}. Pick an area to start.", form.name.trim()))
      go("/explore")
    }, 600)
  }
  return (
    <Frame title={tr("Create your account")} text={tr("Then pick an area and see how it scores.")}>
      <form noValidate onSubmit={submit} className="grid gap-4">
        <Input label={tr("Name")} autoComplete="name" value={form.name} error={errors.name} onChange={(e: Change) => setForm({ ...form, name: e.target.value })} />
        <Input label={tr("Email")} type="email" autoComplete="email" value={form.email} error={errors.email} onChange={(e: Change) => setForm({ ...form, email: e.target.value })} />
        <Input label={tr("Password")} type="password" autoComplete="off" hint={tr("At least 8 characters")} value={form.password} error={errors.password} onChange={(e: Change) => setForm({ ...form, password: e.target.value })} />
        <Button type="submit" disabled={busy} className="mt-2">
          {busy ? (
            <>
              <LuLoaderCircle className="size-4.5 animate-spin" />
              {tr("Creating account...")}
            </>
          ) : (
            tr("Create account")
          )}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        {tr("Already have an account?")}{" "}<Link href="/sign-in" className={textLink}>{tr("Sign in")}</Link>
      </p>
      <DemoNote />
    </Frame>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState("")
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)
  return (
    <Frame title={tr("Reset your password")} text={tr("Enter the email you signed up with.")}>
      {done ? (
        <p aria-live="polite" className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">{tr("On the live site, a reset link would go to {0}. This demo has no email service, so nothing was sent.", email)}</p>
      ) : (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e: { preventDefault: () => void }) => {
            e.preventDefault()
            if (validEmail(email)) setDone(true)
            else setError(tr("Enter an email like name@example.com"))
          }}
        >
          <Input label={tr("Email")} type="email" autoComplete="email" value={email} error={error} onChange={(e: Change) => { setEmail(e.target.value); setError("") }} />
          <Button type="submit">{tr("Send reset link")}</Button>
        </form>
      )}
      <p className="mt-6 text-sm">
        <Link href="/sign-in" className={textLink}>{tr("Back to sign in")}</Link>
      </p>
    </Frame>
  )
}
