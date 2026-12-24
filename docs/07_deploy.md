# 07_deploy.md: Put Domroy online (child of PARENT.md)

Do the steps in this order. Merge to `main` first, because both hosts deploy from `main`. Never paste a password or connection string in chat, an issue or Git.

## 1. Database: MongoDB Atlas (free)
1. Create a free cluster in Singapore, or the closest region offered.
2. **Database Access:** add a user for the app, with read and write access to the `domroy` database only.
3. **Network Access:** allow `0.0.0.0/0`. Render's free service has no fixed address, so the long password is the protection.
4. Copy the connection string and put the database name at the end: `mongodb+srv://...mongodb.net/domroy`

## 2. API: Render (free)
1. **New > Blueprint**, choose this repository. Render reads `render.yaml`.
2. Fill in `MONGODB_URI`, and `BETTER_AUTH_URL` with the website address from step 3, for example `https://domroy.vercel.app`. If the final address is different, change it here afterwards, or sign-in is refused.
3. Open `https://<your-api>.onrender.com/api/health`. It should say `ok`.

4. Optional: Thida's AI needs a key in `LLM_API_KEY`. Steps in `09_thida_ai.md`.
5. Optional: "Continue with Google" needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Steps in `11_google_login.md`.
6. Optional: Telegram alerts need a bot token in `TELEGRAM_BOT_TOKEN`. Steps in `08_telegram_alerts.md`.

## 3. Website: Vercel (free)
1. **Add New > Project**, choose this repository, and set **Root Directory** to `frontend`. Keep "Include files outside the root directory in the Build Step" on.
2. Add the environment variables **before the first build**. After a change, redeploy.
   - `API_ORIGIN`: the Render address, without `/api` at the end
   - `NEXT_PUBLIC_CARTO_KEY`: optional, leave it out. The background map uses OpenStreetMap, and changes to OpenFreeMap by itself if that is blocked. Neither needs a key or account. With a CARTO key here, CARTO is tried before OpenFreeMap

## 4. Demo listings, once
On a laptop, with `MONGODB_URI` for the live database in `backend/.env`:

```bash
cd backend
npm ci
npm run seed:demo      # safe to run twice
```

Then put your development database back in `.env`.

## 5. Check on a phone, using mobile data
- [ ] The map, colors and Top 5 show, and streets show behind them
- [ ] Tapping number 1 shows 14,104 people
- [ ] "Data and method" opens
- [ ] Ask Thida "Where should a new clinic go?". With a key, the line under the answer says "Written by AI"
- [ ] Create a landlord account, add a listing, see it in the marketplace, mark it as inactive
- [ ] Try a wrong password 11 times within a minute, then once on a different network. Only the first network should be blocked. If both are, set `CLIENT_IP_HEADER` on Render to the header that holds the visitor's address. All limits in `02_backend.md` count visitors this way

## Before the pitch
Render's free service sleeps after 15 minutes without visits and takes about a minute to wake. Open the site 5 minutes early and keep the tab open. If the API is asleep, the map and Top 5 still show from the copy on the website after 5 seconds. Business scores, listings and sign-in wait for the API.
