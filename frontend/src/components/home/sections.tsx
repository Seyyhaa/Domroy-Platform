import { tr } from "@/lib/i18n"
import { areas, localName } from "@/data/engine"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import office from "@/assets/office.png"
import shopfront from "@/assets/shopfront.png"
import shophouse from "@/assets/shophouse.png"
import { update, useStore } from "@/lib/store"
import HomeButton from "./home-button"
import {
  ArrowRightIcon,
  BuildingIcon,
  ChartIcon,
  CheckIcon,
  FileIcon,
  KeyIcon,
  LayersIcon,
  LogoMark,
  MinusIcon,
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
export function Hero({ signedIn }: { signedIn: boolean }) {
  const { user } = useStore()
  const firstName = (user?.name ?? "Sokha").split(/\s+/)[0] || "Sokha"

  return (
    <section id="top" className="relative overflow-hidden bg-deep [color-scheme:dark]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(60%_60%_at_80%_20%,color-mix(in_oklab,var(--blue)_100%,transparent),transparent)]"
      />
      <Container className="relative grid items-center gap-12 pb-24 pt-16 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:pb-32 lg:pt-24">
        <div className="hero-copy">
          <p className="hero-fade inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm text-muted">
            <span className="size-1.5 rounded-full bg-acc" />
            {signedIn ? tr("Welcome back, {0}", firstName) : tr("Location intelligence for Cambodia")}
          </p>
          <h1 className="hero-title mt-6 text-balance text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            {tr("Know the location before you commit")}
          </h1>
          <p className="hero-fade mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted">
            {tr("Search any area in Phnom Penh, see demand, competitors and access, then find a property that fits. One clear score, with the sources behind it.")}
          </p>
          <div className="hero-fade mt-8 flex flex-wrap items-center gap-6">
            <HomeButton href="/explore">
              {signedIn ? tr("Open your workspace") : tr("Explore a location")}
              <ArrowRightIcon size={18} />
            </HomeButton>
            <TextLink href="#reports">{tr("See a sample report")}</TextLink>
          </div>
          <dl className="hero-stats mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-6">
            {[
              ["25", tr("Provinces")],
              [tr("40k+"), tr("Places mapped")],
              [tr("3 min"), tr("To a first score")],
            ].map(([v, l]) => (
              <div key={l}>
                <dt className="text-sm text-muted">{l}</dt>
                <dd className="font-heading text-2xl font-bold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <MapPreview />
      </Container>
    </section>
  )
}

/* ---------------- Problem ---------------- */
export function Problem() {
  const items = [
    { icon: LayersIcon, title: tr("Data is scattered"), text: tr("Population, traffic and rent figures live in different places, if they exist at all.") },
    { icon: QuestionIcon, title: tr("Competitors are unknown"), text: tr("You find out who is next door after you sign the lease, not before.") },
    { icon: BuildingIcon, title: tr("Listings lack context"), text: tr("A listing shows the room, not the street, the customers or the risks around it.") },
  ]
  return (
    <section className="py-24 lg:py-32">
      <Container className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <SectionHead
          eyebrow={tr("The problem")}
          title={tr("Choosing a location in Cambodia is mostly guesswork")}
          text={tr("Most decisions rely on a site visit and a hunch. A wrong choice can cost a year of rent.")}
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
    { icon: PinIcon, title: tr("Location intelligence"), text: tr("Population, foot traffic, facilities and access for any area, on one map."), href: "/explore" },
    { icon: SparkIcon, title: tr("AI analysis"), text: tr("A score for your business type, with plain reasons and the data sources behind it."), href: "/analysis" },
    { icon: TargetIcon, title: tr("Competitor intelligence"), text: tr("See every competitor in your radius with distance, rating and whether they compete directly."), href: "/competitors" },
    { icon: BuildingIcon, title: tr("Property marketplace"), text: tr("Verified shops, offices and shophouses, each with a location score attached."), href: "/marketplace" },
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
    { icon: SearchIcon, title: tr("Find an area"), text: tr("Search a place or draw a radius of 500m, 1km or 2km on the map.") },
    { icon: ChartIcon, title: tr("Analyze it for your business"), text: tr("Pick a category and budget. Get a score with strengths and weaknesses.") },
    { icon: KeyIcon, title: tr("Act on the results"), text: tr("Find a property nearby or share the report with partners.") },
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

/* ---------------- Sample report ---------------- */
export function SampleReport() {
  const bars = [
    { label: tr("Demand"), value: 88 },
    { label: tr("Competition"), value: 64 },
    { label: tr("Accessibility"), value: 91 },
    { label: tr("Cost"), value: 58 },
  ]
  return (
    <section id="reports" className="scroll-mt-16 bg-panel py-24 lg:py-32">
      <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHead
            eyebrow={tr("Reports")}
            title={tr("A report you can actually read")}
            text={tr("The summary comes first, then the details. Every number links to its source, so you can check it yourself.")}
          />
          <ul data-anim="stagger" className="mt-8 space-y-3 text-ink">
            {[tr("Score summary on the first page"), tr("Strengths and weaknesses in plain language"), tr("Print-friendly A4, easy to share")].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <CheckIcon size={18} className="text-link" />
                {t}
              </li>
            ))}
          </ul>
          <div data-anim="fade" className="mt-10">
            <HomeButton href="/reports/sample">
              {tr("View sample report")}
              <ArrowRightIcon size={18} />
            </HomeButton>
          </div>
        </div>

        <article
          data-anim="report"
          className="rounded-lg border border-line bg-bg p-6 shadow-[0_40px_80px_-48px_rgb(0_0_0/0.5)] sm:p-8"
          aria-label={tr("Sample report preview")}
        >
          <header className="flex items-start justify-between gap-4 border-b border-line pb-6">
            <div>
              <p className="flex items-center gap-2 text-sm text-muted">
                <FileIcon size={16} />{" "}{tr("Location report · Sample data")}
              </p>
              <h3 className="mt-2 text-xl font-bold text-ink">{tr("Specialty café in BKK1, 1km radius")}</h3>
            </div>
            <div className="text-right">
              <p className="font-heading text-4xl font-extrabold leading-none text-ink">
                <span data-anim="count">82</span>
              </p>
              <p className="text-xs text-muted">{tr("out of 100")}</p>
            </div>
          </header>
          <dl data-anim="bar-x" className="mt-6 space-y-4">
            {bars.map((b) => (
              <div key={b.label}>
                <div className="flex justify-between text-sm">
                  <dt className="text-muted">{b.label}</dt>
                  <dd className="font-semibold tabular-nums text-ink">{b.value}</dd>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-panel">
                  <div data-bar className="h-full rounded-full bg-link" style={{ width: `${b.value}%` }} />
                </div>
              </div>
            ))}
          </dl>
          <div data-anim="stagger" className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <h4 className="text-sm font-bold text-ink">{tr("Strengths")}</h4>
              <ul className="mt-3 space-y-2 text-sm text-muted">
                {[tr("Strong weekday office foot traffic"), tr("Near 3 international schools"), tr("Two main roads within 300m")].map((t) => (
                  <li key={t} className="flex gap-2">
                    <CheckIcon size={16} className="mt-0.5 shrink-0 text-link" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-bold text-ink">{tr("Weaknesses")}</h4>
              <ul className="mt-3 space-y-2 text-sm text-muted">
                {[tr("6 direct competitors nearby"), tr("Rent above city average")].map((t) => (
                  <li key={t} className="flex gap-2">
                    <MinusIcon size={16} className="mt-0.5 shrink-0 text-acc" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-8 border-t border-line pt-4 text-xs text-muted">
            {tr("Sources: sample census estimates, sample places directory, sample rent listings.")}
          </p>
        </article>
      </Container>
    </section>
  )
}

/* ---------------- Who it's for ---------------- */
export function Audience() {
  const groups = [
    { icon: StoreIcon, title: tr("Business owners"), problem: tr("Opening a café, clinic or shop?"), fix: tr("Compare areas before signing a lease.") },
    { icon: LayersIcon, title: tr("Franchise and retail teams"), problem: tr("Planning your next 10 branches?"), fix: tr("Rank areas with the same criteria every time.") },
    { icon: KeyIcon, title: tr("Property agents"), problem: tr("Listings that look like every other?"), fix: tr("Attach a location score that helps tenants decide.") },
    { icon: ChartIcon, title: tr("Investors"), problem: tr("Need evidence, not opinions?"), fix: tr("Shareable reports with sources for every number.") },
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

/* ---------------- Property preview ---------------- */
type Property = {
  id: number
  route: string
  img: StaticImageData
  title: string
  price: string
  size: string
  area: string
  type: string
  verified: boolean
}

const sampleProperties: Property[] = [
  { id: 1, route: "/marketplace/p4", img: shopfront, title: "Corner shopfront on Street 278", price: "$2,400/mo", size: "120 m²", area: "BKK1", type: "Retail", verified: true },
  { id: 2, route: "/marketplace/p2", img: office, title: "Open-plan office, 14th floor", price: "$3,800/mo", size: "260 m²", area: "Daun Penh", type: "Office", verified: true },
  { id: 3, route: "/marketplace/p3", img: shophouse, title: "Three-storey shophouse", price: "$1,600/mo", size: "210 m²", area: "Toul Kork", type: "Shophouse", verified: false },
]

const areaLabel = (name: string) => localName(areas.find((a) => a.name === name) ?? { name })

export function PropertyPreview() {
  const [state, setState] = useState<"loading" | "ready">("loading")
  const listRef = useRef<HTMLUListElement>(null)
  const properties = sampleProperties

  useEffect(() => {
    const t = setTimeout(() => setState("ready"), 500)
    return () => clearTimeout(t)
  }, [])

  useLayoutEffect(() => {
    if (state !== "ready" || !listRef.current) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const items = Array.from(listRef.current.querySelectorAll<HTMLElement>("[data-prop-card]"))
    if (!items.length) return
    const ctx = gsap.context(() => {
      gsap.set(items, { clipPath: "inset(100% 0% 0% 0% round 8px)", y: 40 })
      ScrollTrigger.batch(items, {
        start: "top 90%",
        once: true,
        onEnter: (els) =>
          gsap.to(els, {
            clipPath: "inset(0% 0% 0% 0% round 8px)",
            y: 0,
            duration: 1.1,
            ease: "expo.out",
            stagger: 0.12,
            clearProps: "clipPath,transform",
          }),
      })
    }, listRef)
    ScrollTrigger.refresh()
    return () => ctx.revert()
  }, [state])

  return (
    <section className="bg-panel py-24 lg:py-32">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHead eyebrow={tr("Marketplace")} title={tr("Properties with the location already checked")} />
          <TextLink href="/marketplace">{tr("Browse marketplace")}</TextLink>
        </div>
        <p className="mt-4 text-sm text-muted">{tr("Sample data")}</p>

        <ul ref={listRef} className="mt-8 grid gap-6 md:grid-cols-3" aria-busy={state === "loading"}>
          {state === "loading" &&
            [0, 1, 2].map((i) => (
              <li key={i} className="overflow-hidden rounded-lg border border-line bg-bg" aria-hidden="true">
                <div className="aspect-[4/3] animate-pulse bg-line" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-line" />
                  <div className="h-4 w-1/3 animate-pulse rounded bg-line" />
                </div>
              </li>
            ))}

          {state === "ready" && properties.length === 0 && (
            <li className="col-span-full rounded-lg border border-dashed border-line bg-bg p-12 text-center">
              <p className="font-semibold text-ink">{tr("No properties in this area yet")}</p>
              <p className="mt-1 text-muted">{tr("Try a larger radius or another area.")}</p>
            </li>
          )}

          {state === "ready" &&
            properties.map((p) => (
              <li key={p.id} data-prop-card>
                <Link
                  href={p.route}
                  className="group block overflow-hidden rounded-lg border border-line bg-bg transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-32px_rgb(0_0_0/0.4)]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <Image
                      src={p.img}
                      alt={tr(p.title)}
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <span className="absolute left-4 top-4 rounded-md bg-bg/90 px-3 py-1 text-xs font-semibold text-ink backdrop-blur">
                      {tr(p.type)}
                    </span>
                  </div>
                  <div className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <h3 className="font-semibold text-ink">{tr(p.title)}</h3>
                      <p className="shrink-0 font-heading font-bold text-ink">{p.price.replace("/mo", tr("/mo"))}</p>
                    </div>
                    <div className="mt-3 flex items-center gap-3 text-sm text-muted">
                      <span>{areaLabel(p.area)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{p.size}</span>
                      {p.verified ? (
                        <span className="ml-auto inline-flex items-center gap-1 font-medium text-link">
                          <ShieldIcon size={16} />{" "}{tr("Verified")}
                        </span>
                      ) : (
                        <span className="ml-auto">{tr("Not verified")}</span>
                      )}
                    </div>
                  </div>
                </Link>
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
          className="relative overflow-hidden rounded-lg bg-deep px-8 py-16 text-center [color-scheme:dark] sm:px-16 sm:py-24"
        >
          <div data-cta-ring aria-hidden="true" className="absolute -right-24 -top-24 size-80 rounded-full border border-line" />
          <div data-cta-ring aria-hidden="true" className="absolute -right-8 -top-8 size-48 rounded-full border border-line" />
          <h2 className="relative mx-auto max-w-2xl text-balance text-3xl font-extrabold tracking-tight text-ink sm:text-5xl">
            {tr("Start with one location")}
          </h2>
          <p className="relative mx-auto mt-4 max-w-lg text-lg text-muted">
            {tr("Search an area you are already considering and see its score in a few minutes.")}
          </p>
          <div className="relative mt-10">
            <HomeButton href="/explore">
              {tr("Get Started")}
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
  const { language } = useStore()
  const cols: { title: string; links: [string, string][] }[] = [
    {
      title: tr("Product"),
      links: [
        [tr("Explore map"), "/explore"],
        [tr("Location analysis"), "/analysis"],
        [tr("Competitors"), "/competitors"],
        [tr("Reports"), "/reports"],
      ],
    },
    {
      title: tr("Solutions"),
      links: [
        [tr("Business owners"), "#solutions"],
        [tr("Franchise teams"), "#solutions"],
        [tr("Property agents"), "#solutions"],
        [tr("Investors"), "#solutions"],
      ],
    },
    {
      title: tr("Company"),
      links: [
        [tr("About"), "#about"],
        [tr("Contact"), "/assistant"],
        [tr("Privacy"), "#top"],
        [tr("Terms"), "#top"],
      ],
    },
  ]

  return (
    <footer id="about" data-anim="footer" className="scroll-mt-16 border-t border-line">
      <Container className="grid gap-12 py-16 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <LogoMark className="text-ink" />
          <p className="mt-4 max-w-xs leading-relaxed text-muted">
            {tr("Location intelligence and property discovery for Cambodia, built in Phnom Penh.")}
          </p>
          <div className="mt-6 inline-flex rounded-lg border border-line p-1 text-sm" role="group" aria-label={tr("Language")}>
            <button
              type="button"
              aria-pressed={language === "en"}
              onClick={() => update({ language: "en" })}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                language === "en" ? "bg-panel font-semibold text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {"English"}
            </button>
            <button
              type="button"
              aria-pressed={language === "km"}
              onClick={() => update({ language: "km" })}
              lang="km"
              className={`rounded-md px-3 py-1.5 transition-colors ${
                language === "km" ? "bg-panel font-semibold text-ink" : "text-muted hover:text-ink"
              }`}
            >
              ខ្មែរ
            </button>
          </div>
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
        <p>{tr("Data shown on this page is sample data.")}</p>
      </Container>
    </footer>
  )
}
