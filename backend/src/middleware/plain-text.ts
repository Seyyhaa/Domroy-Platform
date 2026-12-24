import { z } from "zod";

/**
 * Text that people type is stored and shown as plain text. The website already escapes it.
 * Refusing code here protects every other place that may show it later, such as an email.
 * "5 < 10" and "<3" are fine: only a "<" that could start an HTML tag is refused.
 * The website has the same rule in frontend/src/lib/safe.ts.
 */
const code = /<[a-z!/?]|\b(?:java|vb)script\s*:|\bdata\s*:\s*text\/html/i;
export const hasCode = (text: string) => code.test(text);
export const NO_CODE = "HTML and script code are not allowed here";

/** Invisible characters that can hide code or turn the text around. Khmer needs U+200B, so it stays. */
// eslint-disable-next-line no-control-regex
const hidden = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export const cleanText = (text: string) => text.replace(/\r\n?/g, "\n").replace(hidden, "");

/** Cleans a text, refuses code in it, and then checks the length. */
export const plainText = (length: z.ZodString) =>
  z
    .string()
    .transform(cleanText)
    .pipe(length.refine((text) => !hasCode(text), NO_CODE));

/** A phone number or an email, with a name in front if there is one: "Dara | 012 345 678". */
const contactForm = /^(?:[^|]{1,50} \| )?(?:[+\d][\d\s-]{6,}|[\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)+)$/i;
export const isContact = (text: string) => contactForm.test(text);
