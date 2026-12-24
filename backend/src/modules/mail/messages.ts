import type { Mail } from "./mailer.js";

/*
 * Plain text in both languages, because we don't know which one someone reads.
 * The name of the account is never in an email: a stranger could sign up with someone else's
 * address and write an advertisement as their name.
 *
 * The secret part of a link comes after "#". Browsers keep that part to themselves, and the page
 * sends a password secret in the body of a request, so it is never in the log of a server.
 */
const link = (siteUrl: string, page: string, token: string) =>
  `${new URL(page, siteUrl).href}#${encodeURIComponent(token)}`;

export const confirmEmail = (siteUrl: string, to: string, token: string): Mail => ({
  to,
  subject: "Confirm your email for Domroy",
  text: `Someone made a Domroy account with this email address. If it was you, open this link to confirm it:

${link(siteUrl, "/confirm-email", token)}

The link works for 24 hours. If it wasn't you, ignore this email.

---

មាននរណាម្នាក់បានបង្កើតគណនី Domroy ដោយប្រើអ៊ីមែលនេះ។ ប្រសិនបើជាអ្នក សូមបើកតំណខាងលើដើម្បីបញ្ជាក់។ តំណនេះប្រើបាន 24 ម៉ោង។ ប្រសិនបើមិនមែនជាអ្នកទេ សូមកុំអើពើនឹងអ៊ីមែលនេះ។
`,
});

export const resetPassword = (siteUrl: string, to: string, token: string): Mail => ({
  to,
  subject: "Choose a new password for Domroy",
  text: `Someone asked for a new password for your Domroy account. If it was you, open this link to choose one:

${link(siteUrl, "/reset-password", token)}

The link works once, for 1 hour. If it wasn't you, ignore this email. Your password stays the same.

---

មាននរណាម្នាក់បានស្នើសុំពាក្យសម្ងាត់ថ្មីសម្រាប់គណនី Domroy របស់អ្នក។ ប្រសិនបើជាអ្នក សូមបើកតំណខាងលើដើម្បីជ្រើសរើសពាក្យសម្ងាត់ថ្មី។ តំណនេះប្រើបានតែម្តង ក្នុងរយៈពេល 1 ម៉ោង។ ប្រសិនបើមិនមែនជាអ្នកទេ សូមកុំអើពើនឹងអ៊ីមែលនេះ។ ពាក្យសម្ងាត់របស់អ្នកនៅដដែល។
`,
});
