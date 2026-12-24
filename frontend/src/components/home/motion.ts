import { getLanguage } from "@/lib/i18n"
import { useEffect, useLayoutEffect, type RefObject } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import Lenis from "lenis"
import "lenis/dist/lenis.css"

gsap.registerPlugin(ScrollTrigger, SplitText)

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
const NAV_OFFSET = -72

let lenis: Lenis | null = null

/** Smooth-scrolls to an element, through Lenis when it is running. */
export function scrollToElement(el: HTMLElement) {
  if (lenis) lenis.scrollTo(el, { offset: NAV_OFFSET })
  else el.scrollIntoView()
}

/** Inertia (Lenis) scrolling, kept in sync with ScrollTrigger. */
export function useSmoothScroll() {
  useEffect(() => {
    if (reduced()) return
    const instance = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) })
    lenis = instance
    instance.on("scroll", ScrollTrigger.update)
    const tick = (time: number) => instance.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      instance.destroy()
      lenis = null
    }
  }, [])
}

const cardHidden = "inset(100% 0% 0% 0% round 8px)"
const cardShown = "inset(0% 0% 0% 0% round 8px)"

/**
 * All homepage motion. Elements opt in with data-anim:
 * eyebrow, fade, words, scrub-words, stagger, card, bar-x, count, steps, report, cta, footer.
 */
export function useHomeMotion(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const scope = root.current
    if (!scope) return
    const q = gsap.utils.selector(scope)
    const mm = gsap.matchMedia(scope)

    mm.add({ motion: "(prefers-reduced-motion: no-preference)", desktop: "(min-width: 1024px)" }, (ctx) => {
      const { motion, desktop } = ctx.conditions as { motion: boolean; desktop: boolean }
      if (!motion) return

      /* Navbar: hide on scroll down, show on scroll up */
      const header = q("header")[0] as HTMLElement | undefined
      if (header) {
        ScrollTrigger.create({
          start: "top -120",
          end: "max",
          onUpdate: (self) => {
            if (header.querySelector('[aria-expanded="true"]')) return
            gsap.to(header, {
              yPercent: self.direction === 1 ? -100 : 0,
              duration: 0.35,
              ease: "power2.out",
              overwrite: true,
            })
          },
          onLeaveBack: () => gsap.to(header, { yPercent: 0, duration: 0.35, overwrite: true }),
        })
      }

      /* Hero intro */
      /* Khmer has no spaces between words, so it can't be split. Its headlines move as one piece. */
      const khmer = getLanguage() === "km"
      const heroTitle = khmer ? null : SplitText.create(q(".hero-title"), { type: "words", mask: "words", wordsClass: "split-word" })
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .from(heroTitle ? heroTitle.words : q(".hero-title"), heroTitle ? { yPercent: 125, duration: 1.1, stagger: 0.05 } : { y: 32, autoAlpha: 0, duration: 1.1 }, 0.08)
        .from(q(".hero-fade"), { y: 24, autoAlpha: 0, duration: 1, stagger: 0.1 }, 0.25)
        .from(q(".hero-stats > div"), { y: 20, autoAlpha: 0, duration: 0.9, stagger: 0.1 }, 0.55)
        .from(q(".hero-map-card"), { y: 40, scale: 0.97, autoAlpha: 0, duration: 1.25 }, 0.25)
        .from(q(".hero-score-card"), { y: 24, autoAlpha: 0, duration: 0.95 }, 0.65)
        .from(q(".hero-score-bar"), { scaleX: 0, duration: 1.1, ease: "power3.out" }, 0.85)

      if (desktop) {
        const hero = { trigger: q("#top")[0], start: "top top", end: "bottom top", scrub: true }
        gsap.to(q(".hero-copy"), { y: -64, ease: "none", scrollTrigger: hero })
        /* Moves the wrapper, not the card: the intro above already moves the card, and two
           animations on one element left it 40px too low after scrolling back up. */
        gsap.to(q(".hero-map"), { y: -28, ease: "none", scrollTrigger: hero })
      }

      /* Eyebrows & supporting paragraphs */
      q('[data-anim="eyebrow"]').forEach((el) => {
        gsap.from(el, {
          y: 14,
          autoAlpha: 0,
          duration: 0.75,
          ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        })
      })
      q('[data-anim="fade"]').forEach((el) => {
        gsap.from(el, {
          y: 20,
          autoAlpha: 0,
          duration: 0.85,
          ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        })
      })

      /* Headlines rise word by word from a mask */
      q('[data-anim="words"]').forEach((el) => {
        if (khmer) {
          gsap.from(el, { y: 28, autoAlpha: 0, duration: 1, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } })
          return
        }
        const split = SplitText.create(el, { type: "words", mask: "words", wordsClass: "split-word" })
        gsap.from(split.words, {
          yPercent: 125,
          duration: 1,
          ease: "expo.out",
          stagger: 0.04,
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        })
      })

      /* Statement lights up word by word as you scroll */
      q('[data-anim="scrub-words"]').forEach((el) => {
        const parts = khmer ? [el] : SplitText.create(el, { type: "words" }).words
        gsap.fromTo(
          parts,
          { opacity: 0.16 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.1,
            scrollTrigger: { trigger: el, start: "top 85%", end: "bottom 50%", scrub: true },
          },
        )
      })

      /* Children fade up in sequence */
      q('[data-anim="stagger"]').forEach((el) => {
        gsap.from(el.children, {
          y: 24,
          autoAlpha: 0,
          duration: 0.85,
          ease: "power3.out",
          stagger: 0.1,
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        })
      })

      /* Cards wipe in from the bottom, row by row */
      const cards = q('[data-anim="card"]')
      if (cards.length) {
        gsap.set(cards, { clipPath: cardHidden, y: 40 })
        ScrollTrigger.batch(cards, {
          start: "top 90%",
          once: true,
          onEnter: (els) =>
            gsap.to(els, {
              clipPath: cardShown,
              y: 0,
              duration: 1.1,
              ease: "expo.out",
              stagger: 0.12,
              clearProps: "clipPath,transform",
            }),
        })
      }

      /* Horizontal score bars grow when their chart comes into view */
      q('[data-anim="bar-x"]').forEach((list) => {
        gsap.from(list.querySelectorAll("[data-bar]"), {
          scaleX: 0,
          transformOrigin: "left center",
          duration: 1.15,
          ease: "power3.out",
          stagger: 0.1,
          scrollTrigger: { trigger: list, start: "top 85%", once: true },
        })
      })

      /* Numbers count up */
      q('[data-anim="count"]').forEach((el) => {
        const end = Number(el.textContent)
        const n = { v: 0 }
        gsap.to(n, {
          v: end,
          duration: 1.5,
          ease: "power2.out",
          onUpdate: () => {
            el.textContent = String(Math.round(n.v))
          },
          scrollTrigger: { trigger: el, start: "top 85%", once: true },
        })
      })

      /* How it works: top rule & coral accent draw across, step numbers pop, text follows */
      q('[data-anim="steps"]').forEach((list) => {
        gsap
          .timeline({ scrollTrigger: { trigger: list, start: "top 80%", once: true } })
          .from(list.querySelectorAll("[data-step-track]"), {
            scaleX: 0,
            transformOrigin: "left center",
            duration: 0.8,
            ease: "power2.inOut",
            stagger: 0.18,
          })
          .from(
            list.querySelectorAll("[data-step-accent]"),
            {
              scaleX: 0,
              transformOrigin: "left center",
              duration: 0.7,
              ease: "expo.out",
              stagger: 0.18,
            },
            0.2,
          )
          .from(
            list.querySelectorAll("[data-step-head]"),
            {
              y: 16,
              autoAlpha: 0,
              duration: 0.65,
              ease: "power3.out",
              stagger: 0.18,
            },
            0.25,
          )
          .from(
            list.querySelectorAll("[data-step-body]"),
            {
              y: 20,
              autoAlpha: 0,
              duration: 0.75,
              ease: "power3.out",
              stagger: 0.12,
            },
            0.35,
          )
      })

      /* Sample report card rises in */
      q('[data-anim="report"]').forEach((el) => {
        gsap.from(el, {
          y: 72,
          scale: 0.96,
          autoAlpha: 0,
          duration: 1.2,
          ease: "expo.out",
          scrollTrigger: { trigger: el, start: "top 85%", once: true },
        })
      })

      /* Final CTA: card rises in, concentric rings expand on scroll, headline settles */
      q('[data-anim="cta"]').forEach((el) => {
        gsap.from(el, {
          clipPath: cardHidden,
          y: 44,
          duration: 1.15,
          ease: "expo.out",
          clearProps: "clipPath,transform",
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        })
        const scrub = { trigger: el, start: "top 90%", end: "bottom 30%", scrub: true }
        gsap.fromTo(
          el.querySelectorAll("[data-cta-ring]"),
          { scale: 0.78 },
          { scale: 1.14, ease: "none", stagger: 0.08, scrollTrigger: scrub },
        )
        gsap.fromTo(
          el.querySelector("h2"),
          { scale: 1.08, yPercent: 18 },
          { scale: 1, yPercent: 0, ease: "none", scrollTrigger: scrub },
        )
      })

      /* Footer lifts as the page ends */
      q('[data-anim="footer"]').forEach((el) => {
        gsap.fromTo(
          el.children,
          { yPercent: 24, opacity: 0.25 },
          {
            yPercent: 0,
            opacity: 1,
            ease: "none",
            stagger: 0.05,
            scrollTrigger: { trigger: el, start: "top bottom", end: "bottom bottom", scrub: true },
          },
        )
      })
    })

    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener("load", refresh)
    document.fonts?.ready.then(refresh)
    return () => {
      window.removeEventListener("load", refresh)
      mm.revert()
    }
  }, [root])
}
