import { LanguageToggle } from "@/components/ui/language-toggle"
import { tr } from "@/lib/i18n"
import Link from "next/link"
import { useEffect, useState, type MouseEvent } from "react"
import { LuMoon, LuSun } from "react-icons/lu"
import { setSignedIn } from "@/lib/session"
import { update, useStore } from "@/lib/store"
import { useMedia } from "@/lib/use-media"
import HomeButton from "./home-button"
import { CloseIcon, LogoMark, MenuIcon } from "./icons"
import { scrollToElement } from "./motion"

export const navLinks = [
  ["Features", "#features"],
  ["How It Works", "#how-it-works"],
  ["Solutions", "#solutions"],
  ["Reports", "#reports"],
  ["About", "#about"],
] as const

export function Logo({ short, className = "" }: { short?: boolean; className?: string }) {
  return (
    <Link href="/" aria-label={tr("Domroy home")} className={`inline-flex min-h-11 items-center rounded-lg ${className}`}>
      <LogoMark short={short} />
    </Link>
  )
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "SD"
}

export function Navbar({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { user, theme } = useStore()
  const displayName = user?.name ?? "Sokha Dara"
  const sysDark = useMedia("(prefers-color-scheme: dark)")
  const isDark = theme === "dark" || (theme === "system" && sysDark)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const onSectionClick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    const el = document.getElementById(href.slice(1))
    if (el) {
      e.preventDefault()
      setOpen(false)
      scrollToElement(el)
      history.replaceState(null, "", href)
    }
  }

  return (
    <header
      className={`sticky top-0 z-50 [color-scheme:dark] bg-deep/90 backdrop-blur-md transition-shadow ${
        scrolled ? "shadow-[0_1px_0_var(--line)]" : ""
      }`}
    >
      <nav
        aria-label={tr("Main")}
        className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 text-ink lg:px-8"
      >
        <a href="#top" onClick={(e) => onSectionClick(e, "#top")} aria-label={tr("Domroy home")} className="rounded-lg">
          <LogoMark />
        </a>

        <ul className="hidden items-center gap-1 lg:flex">
          {navLinks.map(([label, href]) => (
            <li key={href}>
              <a
                href={href}
                onClick={(e) => onSectionClick(e, href)}
                className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink"
              >
                {tr(label)}
              </a>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-2.5 lg:flex">
          <LanguageToggle />
          <button
            type="button"
            onClick={() => update({ theme: isDark ? "light" : "dark" })}
            aria-label={isDark ? tr("Switch to light mode") : tr("Switch to dark mode")}
            title={isDark ? tr("Light mode") : tr("Dark mode")}
            className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-blue/60 hover:text-ink"
          >
            {isDark ? <LuSun className="size-4.5" /> : <LuMoon className="size-4.5" />}
          </button>
          {signedIn ? (
            <>
              <span className="flex items-center gap-2 text-sm text-muted">
                <span className="grid size-8 place-items-center rounded-full bg-blue font-heading text-xs font-bold text-sky">
                  {initialsOf(displayName)}
                </span>
                <span className="hidden xl:inline">{displayName}</span>
              </span>
              <HomeButton href="/explore" className="whitespace-nowrap !px-5 !py-2.5 text-sm">
                {tr("Go to workspace")}
              </HomeButton>
            </>
          ) : (
            <>
              <Link
                href="/explore"
                onClick={() => setSignedIn(true)}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-link hover:underline"
              >
                {tr("Sign In")}
              </Link>
              <HomeButton href="/explore" onClick={() => setSignedIn(true)} className="whitespace-nowrap !px-5 !py-2.5 text-sm">
                {tr("Get Started")}
              </HomeButton>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <LanguageToggle />
          <button
            type="button"
            onClick={() => update({ theme: isDark ? "light" : "dark" })}
            aria-label={isDark ? tr("Switch to light mode") : tr("Switch to dark mode")}
            className="grid size-10 place-items-center rounded-lg text-muted hover:text-ink"
          >
            {isDark ? <LuSun className="size-4.5" /> : <LuMoon className="size-4.5" />}
          </button>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-lg text-ink"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? tr("Close menu") : tr("Open menu")}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line px-6 pb-6 pt-2 text-ink lg:hidden">
          <ul className="flex flex-col">
            {navLinks.map(([label, href]) => (
              <li key={href}>
                <a
                  href={href}
                  onClick={(e) => onSectionClick(e, href)}
                  className="block rounded-lg px-2 py-3 text-base font-medium"
                >
                  {tr(label)}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {signedIn ? (
              <HomeButton href="/explore" className="col-span-2">
                {tr("Go to workspace")}
              </HomeButton>
            ) : (
              <>
                <HomeButton variant="ghost" href="/explore" onClick={() => setSignedIn(true)}>
                  {tr("Sign In")}
                </HomeButton>
                <HomeButton href="/explore" onClick={() => setSignedIn(true)}>
                  {tr("Get Started")}
                </HomeButton>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
