# 12_security.md: Keeping scripts out of Domroy (child of PARENT.md)

An attacker may type code into a form, hoping that it runs in another visitor's browser or in the database. This page lists every place where people can put something in, and what stops it.

## The three locks
1. **At the door.** The API refuses HTML and script code in listings and names, and answers "HTML and script code are not allowed here". The form says the same before it sends. Normal text such as `5 < 10`, `<3` and Khmer is fine. The rule is in `backend/src/middleware/plain-text.ts`, with a copy for the form in `frontend/src/lib/safe.ts`. Change both together.
2. **On the page.** The website shows everything as text, never as HTML. This is the most important lock, and it also covers text that was saved before lock 1 existed.
3. **In the browser.** Every page has a Content Security Policy (`frontend/next.config.ts`). The browser refuses scripts in attributes such as `onerror`, scripts from other websites, and sending data to other websites.

## Every input
| Input | What stops an attack |
|---|---|
| Listing title, description, features | Code refused, hidden characters removed, length limits (100, 1000, 12 × 40) |
| Listing contact | Must be a phone number or an email, with a name in front if there is one. Never becomes a web link. The address is encoded before the email app opens |
| Listing photos | JPEG only, at most 4 of 300 KB, refused with web page code inside, always sent as a picture. The website also redraws each photo |
| Account name | Code refused, 1 to 80 characters. Profile picture addresses are refused, because Domroy has none |
| Name and picture from Google | Come from Google, not from a form, so they are not checked at the door. The name is shown as text, and the picture is never shown |
| Sign-in | Email and password must be text, so database commands such as `{"$ne": null}` are refused. Requests over 20 KB are refused |
| Search and filters | Only known filters with known values. Everything else gets a 400 |
| Page after sign-in (`?next=`) | Only pages of Domroy |
| Saved projects, reports, areas | Stay in the visitor's own browser. Shown as text, and encoded in the downloaded report |
| Questions to Thida | 300 characters, shown as text. Not refused, because nothing runs and she only reads data |
| Thida's answers | Shown as text. Answers with web addresses or numbers that are not in the data are dropped. Listing text reaches the model marked as text from strangers |
| Place names from open data | Shown as text, also on the map |
| Telegram | Messages are sent as plain text. Messages from Telegram need a secret |

## Limits on one visitor
60 changes a minute (saving, editing, deleting), 5 new listings an hour, 10 sign-in tries a minute, and the limits for Thida in `09_thida_ai.md`.

## What is left
- The browser lock is not complete. Next.js writes `<script>` tags into its ready-made pages, so the policy has to allow `'unsafe-inline'` for tags. A stricter policy needs a new code (nonce) for every visit, and then no page can be made in advance, which makes every click slower. Locks 1 and 2 do not depend on it.
- No filter stops every trick against a language model. Thida can only read public data, so the worst case is a strange answer.
- A listing can still hold a false claim. Domroy does not check listings, and says so on each one.

## Rules for new code
- Never use `dangerouslySetInnerHTML` or `innerHTML` with text from a person, the API or open data. On the map, use `textContent`.
- New text field in the API: `plainText(z.string().trim().max(...))`.
- New map or picture source: add its address in `frontend/next.config.ts`, or the browser blocks it.

## Tests
`backend/tests/script-input.test.ts` and `frontend/tests/safe.test.mjs`. Both run with `npm run check`.
