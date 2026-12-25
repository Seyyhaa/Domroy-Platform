# 12_security.md: Floods, copying and personal data (child of PARENT.md)

**Owner:** Kruy Seyha

What Domroy does against attacks today, where it is in the code, and what it does not do yet.

## 1. Floods (DDoS)
| Layer | What it does | Where |
|---|---|---|
| Cloudflare, with the tunnel | Takes in very large attacks before they reach our server. Our server has no open web port, so its web address can't be attacked directly | `compose.tunnel.yaml`, `11_aws_ec2.md` |
| nginx, on our server | For each visitor: 100 pages or files a second, 80 API requests a second, and 300 answers at the same time. Short bursts may be higher. It also cuts off requests that are sent very slowly | `docker/nginx/limits.conf`, `site.conf` |
| API | For each visitor: 4,000 reads a minute, 300 changes a minute, 30 sign-ins a minute, and more | `02_backend.md`, "Limits for one visitor" |
| Thida | A limit for all visitors together, and for the paid models a limit in dollars a day | `09_thida_ai.md` |
| Size | A request can be 20 KB, and 1.7 MB for photos | `backend/src/app.ts` |

Everyone who shares one network, such as the Wi-Fi of an event, counts as one visitor. That is why the numbers are high.

**A large attack from thousands of computers can't be stopped by our own server.** Its connection is full before nginx can say no. Only a network such as Cloudflare can take that in, so use the tunnel for the public site.

**During an attack:** in Cloudflare, open the domain and turn on **Under Attack Mode**. Visitors then wait a few seconds while Cloudflare checks their browser. Turn it off afterwards.

## 2. Copying the site (scraping)
The map and the scores come from open data, so copying them does no harm. The owners' **phone numbers and emails** are what we protect:

- A search or a listing no longer contains the contact. Visitors press **Show contact**, for one listing at a time.
- One visitor can open 30 contacts an hour and 100 a day (`backend/src/middleware/limits.ts`).
- A search returns at most 100 listings.
- `robots.txt` asks search engines to stay out of the API and personal pages. Only polite programs listen to it.

Someone patient, with many internet addresses, can still collect contacts slowly. Anything a visitor can see can be copied.

## 3. Personal data
| Data | Who can see it | How it is protected |
|---|---|---|
| Password | nobody, also not our team | Only a scrypt hash is saved. At least 15 characters |
| Email and name of the account | only that person, and our team in the database | Never in a search. The listing form suggests the name as the contact name, and the owner can change it |
| Sign-in | only that browser | The cookie can't be read by scripts, and only works over HTTPS on the live site |
| Contact in a listing | everyone who presses Show contact | The form says this before publishing |
| Drafts and their photos | only the owner and admins | Others get "not found" |
| Photos | the same people as the listing | The website removes the place and time that a phone saves inside a photo |
| Telegram chat | only our server | Used for alerts only |
| Questions to Thida | the company of the AI model | Our API doesn't save them, and contacts are never sent to the model |
| Reports, projects, saved places | only that browser | Never sent to us |

- **Email check:** a new listing needs a confirmed email address. **Forgot password** sends a link that works once, for 1 hour, and signs out every browser. Both are on when the email settings are filled in: `13_email.md`.
- **Delete account** is in Settings and asks for the password. People who only use Google must have signed in during the last 10 minutes. It deletes the account, listings, photos, alerts and the Telegram link at once. Old backups still hold them until the backup is deleted.
- People can only change their own listings. Nobody can make themselves an admin.
- The API's log has no emails, internet addresses, passwords or search words. nginx's log does have internet addresses, to find out who attacks. Old lines are deleted after 30 MB.
- The database has no open port on our own server. Secrets are only in `.env`, never in Git.
- Other websites can't show Domroy inside their own page, or send changes in a visitor's name.

## 4. Not done yet
- **Email settings** on the live server: `13_email.md`. Until they are filled in, someone can add listings with an email address that isn't theirs, and nobody can reset a password.
- **Privacy page and terms** on the website. Needed before real owners use it.
- **On Render** (`07_deploy.md`), someone who calls the API address directly can fake their internet address and get around the limits. On our own server they can't, because nginx sets the address.
- **A second step at sign-in** for admins.
- The full list of allowed scripts and map servers in the Content Security Policy. Today it only covers framing, forms and plugins.

## 5. Check it on the live site
Use your own domain. This opens one listing's contact 31 times, and the last answer should be `429`:

```bash
for i in $(seq 31); do curl -s -o /dev/null -w "%{http_code} " https://YOUR-DOMAIN/api/listings/LISTING-ID/contact; done
```

Afterwards, "Show contact" is blocked for your own network for an hour. Never test floods on the live site: AWS and Cloudflare may see it as an attack.
