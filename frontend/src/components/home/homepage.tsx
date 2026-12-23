"use client"

import { tr } from "@/lib/i18n"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { fromOldHash } from "@/lib/routes"
import { useSignedIn } from "@/lib/session"
import { useHomeMotion, useSmoothScroll } from "./motion"
import { Navbar } from "./navbar"
import {
  Audience,
  Features,
  FinalCta,
  Footer,
  Hero,
  HowItWorks,
  Problem,
  PropertyPreview,
  SampleReport,
} from "./sections"

export function Homepage() {
  const root = useRef<HTMLDivElement>(null)
  const signedIn = useSignedIn()
  const router = useRouter()

  /* Links saved from the old version looked like /#report-sample. Send them to the new address. */
  useEffect(() => {
    const path = fromOldHash(window.location.hash)
    if (path) router.replace(path)
  }, [router])

  useSmoothScroll()
  useHomeMotion(root)

  return (
    <div ref={root} className="min-h-screen bg-bg text-ink">
      <a
        href="#main"
        className="sr-only z-[60] rounded-lg bg-acc px-4 py-2 font-semibold text-deep focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {tr("Skip to content")}
      </a>
      <Navbar signedIn={signedIn} />
      <main id="main">
        <Hero signedIn={signedIn} />
        <Problem />
        <Features />
        <HowItWorks />
        <SampleReport />
        <Audience />
        <PropertyPreview />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
