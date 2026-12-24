# 13_email.md: Email for passwords and new accounts (child of PARENT.md)

**Owner:** Kruy Seyha

With email turned on:
- **Forgot password** sends a link to choose a new one.
- A new account gets a link to **confirm the email address**. People can sign in and use everything without it, but their first new listing waits until they open the link.

Without the settings below, Domroy works as before, and both are off.

## 1. With Gmail (free, no domain needed)
Use the team's Gmail account, not a personal one.

1. Open https://myaccount.google.com/security and turn on **2-Step Verification**.
2. Open https://myaccount.google.com/apppasswords, type the name `Domroy`, and press **Create**.
3. Google shows 16 letters once. That is the **app password**. It is a secret: never put it in a chat or in Git.
4. Connect to the server and open the settings:
   ```bash
   ssh -i ~/Downloads/domroy.pem ubuntu@13.250.1.2
   nano ~/domroy/.env
   ```
5. Add two lines, with the 16 letters without spaces. Save with Ctrl+O, Enter, Ctrl+X.
   ```
   EMAIL_USER=your-team@gmail.com
   EMAIL_PASSWORD=abcdefghijklmnop
   ```
6. Turn it on, and send yourself a test:
   ```bash
   cd ~/domroy/code
   sudo docker compose up -d
   sudo docker compose exec api node dist/scripts/test-email.js you@example.com
   ```

A normal Gmail account can send about 500 emails a day. If the password leaks, delete it on the page of step 2 and make a new one.

## 2. With another service
Any service with SMTP works, such as Brevo, Resend or Amazon SES. Most ask you to add a few DNS records to your domain first. Then set:

| Setting | Use |
|---|---|
| `EMAIL_USER`, `EMAIL_PASSWORD` | from the page "SMTP" of the service |
| `EMAIL_HOST`, `EMAIL_PORT` | from the same page. 465 is best, 587 also works |
| `EMAIL_FROM` | the address that people see, on your domain |

**On Render's free plan, Gmail doesn't work:** [Render blocks the ports 25, 465 and 587](https://render.com/docs/free). A paid plan, or a service that also offers port 2525, gets around that. Our own server on AWS has no problem.

## 3. Before the demo
Confirm the email of the account you will use on stage, or adding a listing stops at the last step. Accounts made before email was turned on also have to confirm once: **Settings > Send the link again**.

## 4. How it is protected
- The link in the email works once, for 1 hour (password), or for 24 hours (address).
- "Forgot password" gives the same answer for an address without an account, so nobody can find out who uses Domroy.
- A new password signs out every browser.
- One address gets at most 5 emails an hour. One visitor can ask for 10 links an hour.
- The secret of a password link is never in a log. The one for confirming an address can be in nginx's log, but it can only confirm that address, not sign in. Email addresses are never in the API's log.

## When something is wrong
| Message | Do this |
|---|---|
| `EAUTH` | Wrong app password. Make a new one, and paste it without spaces |
| `ETIMEDOUT`, `ESOCKET` or `ECONNECTION` | The host blocks email ports, or `EMAIL_HOST` or `EMAIL_PORT` is wrong |
| Sent, but nothing arrives | Look in the spam folder. With your own domain, check the DNS records that the service asked for |
| Something else | `sudo docker compose logs api` and look for `Email not sent` |
