# 11_google_login.md: Continue with Google (child of PARENT.md)

People can sign in with Google, next to email and password. Nobody needs an account to browse. Adding a listing still needs the account type landlord or broker.

Without the two settings below, the button is hidden and everything else works.

## Turn it on (once)
You need the public website address first (`07_deploy.md`, step 3). The examples use `https://domroy.vercel.app`: use your own address instead.

1. Open https://console.cloud.google.com/auth/overview, make a project named `Domroy`, and press **Get started**.
   - App name `Domroy`, and an email for support
   - Audience: **External**
   - Your email for contact
2. Open **Clients > Create client**, and choose **Web application**.
3. Under **Authorized redirect URIs**, add these two. They must match exactly, without a `/` at the end:
   ```
   https://domroy.vercel.app/api/auth/callback/google
   http://localhost:5173/api/auth/callback/google
   ```
   Use the address of the **website**, not of Render. Leave "Authorized JavaScript origins" empty.
4. Press **Create**, and copy the client ID and the client secret. **Google shows the secret only once. It is a password: never put it in chat, an issue or Git.** If it is lost or leaks, make a new one on the same page.
5. On Render: **domroy-api > Environment**, add both and save. Render restarts the API.
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`

   Check there that `BETTER_AUTH_URL` is exactly the website address, such as `https://domroy.vercel.app`. **Vercel needs no new setting.**
6. In Google, open **Audience** and press **Publish app**. Domroy only asks for the name, email address and profile picture, so Google does not have to review it first. Until Google has checked the brand, its page can show the website address instead of the name Domroy.
7. Check: open the website's sign-in page, press **Continue with Google**, and come back signed in.

On a laptop, put the same two settings in `backend/.env`.

## When it doesn't work
| What you see | What to do |
|---|---|
| No button | One of the two settings is missing on Render, or the API is still waking up (about a minute) |
| `redirect_uri_mismatch` at Google | The address in step 3 is not exactly `BETTER_AUTH_URL` + `/api/auth/callback/google`. A change at Google can take 5 minutes to a few hours |
| `disallowed_useragent` at Google | The site was opened inside another app, such as Facebook. Google refuses that: open it in Chrome or Safari |
| "Google sign-in didn't work" | Often a wrong client secret. Look at the log on Render |
| "This email already has a Domroy account" | Sign in with the password. See below |
| It fails on a Vercel preview address | Expected: it only works on the address in `BETTER_AUTH_URL` |

## How it works
- A new person gets the account type "Looking for a place", or the type they chose on the sign-up page. They can change it in Settings. Google can never make someone an admin.
- **A Google account joins a password account with the same email only when that email was confirmed** (`13_email.md`). Otherwise, someone could sign up with another person's email and get into that person's account later.
- Someone who only uses Google has no password. To delete the account, they must have signed in during the last 10 minutes.
- Stored: name, email, the address of the profile picture, and Google's tokens, encrypted. Domroy never sees the Google password.
- The code is in `backend/src/modules/auth/auth.ts` and `frontend/src/views/auth.tsx`. The tests in `backend/tests/google.test.ts` use a pretend Google.

## Not included
Facebook needs a Meta developer app, and Telegram needs its own sign-in code. Email, password and Google are enough for the demo.
