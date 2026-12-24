import { tr } from "@/lib/i18n"
import facts from "@/data/facts.json"
import { getStatic, useData, type Top5 } from "@/lib/api"
import { count } from "@/lib/labels"
import { useStore } from "@/lib/store"
import Link from "next/link"
import { type MouseEvent, type ReactNode } from "react"
import { LanguageToggle } from "@/components/ui/language-toggle"
import HomeButton from "./home-button"
import {
  ArrowRightIcon,
  BuildingIcon,
  ChartIcon,
  CheckIcon,
  KeyIcon,
  LayersIcon,
  LogoMark,
  PinIcon,
  QuestionIcon,
  SearchIcon,
  ShieldIcon,
  SparkIcon,
  StoreIcon,
  TargetIcon,
} from "./icons"
import MapPreview from "./map-preview"
import { scrollToElement } from "./motion"

function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-7xl px-6 lg:px-8 ${className}`}>{children}</div>
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p data-anim="eyebrow" className="text-sm font-semibold uppercase tracking-[0.14em] text-link">{children}</p>
}

function SectionHead({
  eyebrow,
  title,
  text,
  center,
  scrubTitle,
}: {
  eyebrow: string
  title: string
  text?: string
  center?: boolean
  scrubTitle?: boolean
}) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2
        data-anim={scrubTitle ? "scrub-words" : "words"}
        className="mt-3 text-balance text-3xl font-bold tracking-tight text-ink sm:text-4xl"
      >
        {title}
      </h2>
      {text && (
        <p data-anim="fade" className="mt-4 text-pretty text-lg leading-relaxed text-muted">
          {text}
        </p>
      )}
    </div>
  )
}

/** Smooth scroll for links to a section of this page. */
function scrollToSection(e: MouseEvent<HTMLAnchorElement>, href: string) {
  const el = document.getElementById(href.slice(1))
  if (!el) return
  e.preventDefault()
  scrollToElement(el)
  history.replaceState(null, "", href)
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  const className = "group inline-flex items-center gap-1.5 rounded font-semibold text-link"
  const label = (
    <>
      {children}
      <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-0.5" />
    </>
  )
  if (href.startsWith("#")) return <a href={href} onClick={(e) => scrollToSection(e, href)} className={className}>{label}</a>
  return <Link href={href} className={className}>{label}</Link>
}

/* ---------------- Hero ---------------- */
export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-deep on-navy">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(60%_60%_at_80%_20%,color-mix(in_oklab,var(--blue)_100%,transparent),transparent)]"
      />
      <Container className="relative grid items-center gap-12 pb-16 pt-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:pb-20 lg:pt-14">
        <div className="hero-copy">
          <h1 className="hero-title text-balance text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            {tr("Know the location before you commit")}
          </h1>
          <p className="hero-fade mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted">
            {tr("Domroy turns open data into a map of who is left out: where a new clinic or school would reach the most people, and where a new shop has room.")}
          </p>
          <div className="hero-fade mt-8 flex flex-wrap items-center gap-6">
            <HomeButton href="/explore">
              {tr("Open the map")}
              <ArrowRightIcon size={18} />
            </HomeButton>
            <TextLink href="#top-site">{tr("See why one place comes first")}</TextLink>
          </div>
          <dl className="hero-stats mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-line pt-6">
            {[
              [count(facts.beyond_clinic), tr("People over 1 km from a clinic")],
              [count(facts.health_places + facts.education_places), tr("Health and education places")],
              [String(facts.hexes), tr("Areas scored")],
            ].map(([v, l]) => (
              <div key={l}>
                <dt className="text-sm text-muted">{l}</dt>
                <dd className="font-heading text-2xl font-bold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="hero-map">
          <MapPreview />
        </div>
      </Container>
    </section>
  )
}

/* ---------------- Problem ---------------- */
export function Problem() {
  const items = [
    { icon: LayersIcon, title: tr("Data is scattered"), text: tr("Population, clinics, schools and shops are published in different places and formats.") },
    { icon: QuestionIcon, title: tr("The gaps are hard to see"), text: tr("{0} people live more than 1 km from a clinic or hospital. A list of clinics doesn't show where they are.", count(facts.beyond_clinic)) },
    { icon: BuildingIcon, title: tr("Listings lack context"), text: tr("A listing shows the room, not who lives nearby or who already competes there.") },
  ]
  return (
    <section className="py-24 lg:py-32">
      <Container className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <SectionHead
          eyebrow={tr("The problem")}
          title={tr("Choosing a location in Cambodia is mostly guesswork")}
          text={tr("Open data that could help exists, but it is spread out and hard to compare.")}
          scrubTitle
        />
        <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
          {items.map(({ icon: Icon, title, text }) => (
            <li
              key={title}
              data-anim="card"
              className="flex gap-4 rounded-lg border border-line bg-bg p-6 transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-28px_rgb(0_0_0/0.35)]"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-panel text-ink">
                <Icon size={20} />
              </span>
              <div>
                <h3 className="font-semibold text-ink">{title}</h3>
                <p className="mt-1 leading-relaxed text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  )
}

/* ---------------- Features ---------------- */
export function Features() {
  const items = [
    { icon: PinIcon, title: tr("Healthcare and education gaps"), text: tr("See where people live more than 1 km from a clinic or a school, for every part of the city."), href: "/explore" },
    { icon: SparkIcon, title: tr("Top 5 with reasons"), text: tr("Five places for a new clinic or school, each with the people it would reach and why it was chosen."), href: "/explore?layer=school" },
    { icon: TargetIcon, title: tr("Room for a new shop"), text: tr("Compare residents per shop and see the closest coffee shops and restaurants."), href: "/explore?layer=coffee_shop" },
    { icon: BuildingIcon, title: tr("Property marketplace"), text: tr("Look for places to rent or buy in the same area. Listings never change a score."), href: "/marketplace" },
  ]
  return (
    <section id="features" className="scroll-mt-16 bg-panel py-24 lg:py-32">
      <Container>
        <SectionHead eyebrow={tr("Features")} title={tr("Everything you need to choose a location")} center />
        <ul className="mt-16 grid gap-6 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, text, href }) => (
            <li
              key={title}
              data-anim="card"
              className="group rounded-lg border border-line bg-bg p-8 transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-32px_rgb(0_0_0/0.4)]"
            >
              <span className="grid size-12 place-items-center rounded-lg bg-blue text-sky">
                <Icon />
              </span>
              <h3 className="mt-6 text-xl font-bold text-ink">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{text}</p>
              <div className="mt-6">
                <TextLink href={href}>{tr("Learn more")}</TextLink>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  )
}

/* ---------------- How it works ---------------- */
export function HowItWorks() {
  const steps = [
    { icon: SearchIcon, title: tr("Choose what to look for"), text: tr("Healthcare, education, coffee shops or restaurants.") },
    { icon: ChartIcon, title: tr("Open an area"), text: tr("See its score, the numbers behind it and the places nearby, within 500 m, 1 km or 2 km.") },
    { icon: KeyIcon, title: tr("Look for a place"), text: tr("Check the listings in the same area, in their own panel.") },
  ]
  return (
    <section id="how-it-works" className="scroll-mt-16 py-24 lg:py-32">
      <Container>
        <SectionHead eyebrow={tr("How it works")} title={tr("From question to decision in three steps")} />
        <ol data-anim="steps" className="mt-16 grid gap-8 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative pt-8">
              <span data-step-track aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] bg-line" />
              <span data-step-accent aria-hidden="true" className="absolute left-0 top-0 h-[2px] w-16 bg-acc" />
              <div data-step-head className="flex items-center gap-3">
                <span className="font-heading text-sm font-bold text-muted">0{i + 1}</span>
                <Icon size={20} className="text-ink" />
              </div>
              <h3 data-step-body className="mt-4 text-xl font-bold text-ink">{title}</h3>
              <p data-step-body className="mt-2 leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

/* ---------------- The first place in the Top 5, with its real reasons ---------------- */
export function TopSite() {
  const { language } = useStore()
  const { data } = useData("home-top5", () => getStatic<Top5>("top5.json"))
  const site = data?.clinic[0]
  return (
    <section id="top-site" className="scroll-mt-16 bg-panel py-24 lg:py-32">
      <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHead
            eyebrow={tr("Explained, not guessed")}
            title={tr("Every place in the Top 5 comes with its reasons")}
            text={tr("The score is a count of people, so you can check it. AI only helped to word the explanation, and a script checks its numbers.")}
          />
          <ul data-anim="stagger" className="mt-8 space-y-3 text-ink">
            {[tr("Five clinics in the right places would reach {0} people", count(facts.top5_clinic)), tr("Five schools would reach {0} children", count(facts.top5_school)), tr("Listings and payments never change a score")].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <CheckIcon size={18} className="shrink-0 text-link" />
                {t}
              </li>
            ))}
          </ul>
          <div data-anim="fade" className="mt-10">
            <TextLink href="/methodology">{tr("Read the data and method")}</TextLink>
          </div>
        </div>
        <article data-anim="report" className="min-h-80 rounded-lg border border-line bg-bg p-6 shadow-[0_40px_80px_-48px_rgb(0_0_0/0.5)] sm:p-8">
          {site && (
            <>
              <p className="text-sm text-muted">{tr("Number 1 for a new clinic")}</p>
              <h3 className="mt-1 text-2xl font-bold text-ink">{site.sangkat}, {site.khan}</h3>
              <ul className="mt-6 grid gap-3" lang={language}>
                {(language === "km" ? site.explanation_km : site.explanation_en).map((t) => (
                  <li key={t} className="flex gap-3"><CheckIcon size={18} className="mt-1 shrink-0 text-link" />{t}</li>
                ))}
              </ul>
              {language === "km" && !data.meta.khmer_approved_by && <p className="mt-3 text-xs text-muted">{tr("Draft translation")}</p>}
              <div className="mt-6 border-t border-line pt-4"><TextLink href={`/explore?layer=clinic&hex=${site.hex_id}`}>{tr("See it on the map")}</TextLink></div>
            </>
          )}
        </article>
      </Container>
    </section>
  )
}

/* ---------------- Who it's for ---------------- */
export function Audience() {
  const groups = [
    { icon: LayersIcon, title: tr("Government and NGOs"), problem: tr("Which areas are left out?"), fix: tr("See how many people a new clinic or school would reach.") },
    { icon: ShieldIcon, title: tr("Clinic and school operators"), problem: tr("Where should the next one open?"), fix: tr("Start from five places with reasons you can check.") },
    { icon: StoreIcon, title: tr("Small business owners"), problem: tr("Opening a café or restaurant?"), fix: tr("Compare residents and competitors before signing a lease.") },
    { icon: KeyIcon, title: tr("Landlords and brokers"), problem: tr("Have a place to offer?"), fix: tr("List it where people already compare areas.") },
  ]
  return (
    <section id="solutions" className="scroll-mt-16 py-24 lg:py-32">
      <Container>
        <SectionHead eyebrow={tr("Solutions")} title={tr("Who it's for")} text={tr("Built for anyone who has to pick a place and live with the choice.")} />
        <ul className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map(({ icon: Icon, title, problem, fix }) => (
            <li
              key={title}
              data-anim="card"
              className="flex flex-col rounded-lg border border-line bg-bg p-6 transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-28px_rgb(0_0_0/0.35)]"
            >
              <Icon className="text-ink" />
              <h3 className="mt-6 text-lg font-bold text-ink">{title}</h3>
              <p className="mt-2 text-muted">{problem}</p>
              <p className="mt-auto pt-4 font-medium text-ink">{fix}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  )
}

/* ---------------- Final CTA ---------------- */
export function FinalCta() {
  return (
    <section id="get-started" className="scroll-mt-16 py-24 lg:py-32">
      <Container>
        <div
          data-anim="cta"
          className="relative overflow-hidden rounded-lg bg-deep px-8 py-16 text-center on-navy sm:px-16 sm:py-24"
        >
          <div data-cta-ring aria-hidden="true" className="absolute -right-24 -top-24 size-80 rounded-full border border-line" />
          <div data-cta-ring aria-hidden="true" className="absolute -right-8 -top-8 size-48 rounded-full border border-line" />
          <h2 className="relative mx-auto max-w-2xl text-balance text-3xl font-extrabold tracking-tight text-ink sm:text-5xl">
            {tr("Start with one location")}
          </h2>
          <p className="relative mx-auto mt-4 max-w-lg text-lg text-muted">
            {tr("Open the map and see who is left out near you. No account needed.")}
          </p>
          <div className="relative mt-10">
            <HomeButton href="/explore">
              {tr("Open the map")}
              <ArrowRightIcon size={18} />
            </HomeButton>
          </div>
        </div>
      </Container>
    </section>
  )
}

/* ---------------- Footer ---------------- */
export function Footer() {
  const cols: { title: string; links: [string, string][] }[] = [
    { title: tr("Product"), links: [[tr("Explore map"), "/explore"], [tr("Marketplace"), "/marketplace"], [tr("Add property"), "/my-properties/new"]] },
    { title: tr("Trust"), links: [[tr("Data and method"), "/methodology"], [tr("Top 5"), "#top-site"]] },
  ]

  return (
    <footer id="about" data-anim="footer" className="scroll-mt-16 border-t border-line">
      <Container className="grid gap-12 py-16 lg:grid-cols-[1.4fr_repeat(2,1fr)]">
        <div>
          <LogoMark className="text-ink" />
          <p className="mt-4 max-w-xs leading-relaxed text-muted">
            {tr("Location intelligence and property discovery for Cambodia, built in Phnom Penh.")}
          </p>
          <LanguageToggle className="mt-6" />
        </div>
        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="text-sm font-bold text-ink">{c.title}</h2>
            <ul className="mt-4 space-y-3">
              {c.links.map(([label, href]) => (
                <li key={label}>
                  {href.startsWith("#") ? (
                    <a href={href} onClick={(e) => scrollToSection(e, href)} className="text-muted transition-colors hover:text-ink">{label}</a>
                  ) : (
                    <Link href={href} className="text-muted transition-colors hover:text-ink">{label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <Container className="flex flex-wrap justify-between gap-4 border-t border-line py-8 text-sm text-muted">
        <p>{tr("© 2026 Domroy. All rights reserved.")}</p>
        <p>{tr("Open data, updated {0}", facts.data_date)}</p>
      </Container>
    </footer>
  )
}
