/** Checks on text and addresses that come from people. Tested in tests/safe.test.mjs. */

/** The same rule as the API (backend/src/middleware/plain-text.ts), so the form can say it before sending. */
export const hasCode = (text: string) => /<[a-z!/?]|\b(?:java|vb)script\s*:|\bdata\s*:\s*text\/html/i.test(text)
export const NO_CODE = "HTML and script code are not allowed here"

const email = /^[\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)+$/i
export const isContact = (text: string) => email.test(text) || /^[+\d][\d\s-]{6,}$/.test(text)

/** Opens the email or phone app. The contact is encoded, so it can't add other people or text to the email. */
export const contactHref = (contact: string, subject: string, body: string) =>
  contact.includes("@")
    ? `mailto:${encodeURIComponent(contact).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : `tel:${contact.replace(/[^+\d]/g, "")}`

/**
 * Only pages of this website, so a link can't send people somewhere else after signing in. The browser's own
 * reader decides, because it ignores tabs and line breaks: "/<tab>/evil.com" is another website.
 */
export function safeNext(next: string | null) {
  const here = "https://domroy.invalid"
  if (!next?.startsWith("/") || !URL.canParse(next, here)) return "/explore"
  const url = new URL(next, here)
  const path = url.pathname + url.search + url.hash
  return url.origin === here && !path.startsWith("//") ? path : "/explore"
}
