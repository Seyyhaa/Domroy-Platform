import { km } from "./km"

export type Language = "en" | "km"

let active: Language = "en"
export const getLanguage = () => active
/** Called by the language provider in src/app/providers.tsx. Don't call it anywhere else. */
export const setActiveLanguage = (language: Language) => { active = language }

const say = (language: Language, text: string) => (language === "km" && Object.hasOwn(km, text) ? km[text] : text)

/**
 * Shows text in the chosen language. The English text is the key, and src/lib/km.ts holds the Khmer.
 * Values fill {0}, {1} and so on, and are translated too when they are known words:
 *   tr("{0} competitors", 6)
 * Text with no Khmer yet stays in English.
 */
export const tr = (text: string, ...values: (string | number)[]) => trIn(active, text, ...values)

/** The same in a given language. Thida answers in the language of the question, not of the page. */
export const trIn = (language: Language, text: string, ...values: (string | number)[]) =>
  say(language, text).replace(/\{(\d+)\}/g, (_, i) => { const v = values[Number(i)]; return typeof v === "string" ? say(language, v) : String(v) })
