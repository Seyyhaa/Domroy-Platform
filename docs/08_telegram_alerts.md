# 08_telegram_alerts.md: Competitor alerts on Telegram (child of PARENT.md)

A signed-in person opens an area on the map, chooses a shop type and presses **Alert me on Telegram**. The bot writes to them when an update of the open data adds a place of that type there. The area is a hexagon with the chosen radius, or a whole Sangkat.

## Turn it on (once)
1. In Telegram, open **@BotFather** (blue check mark) and send `/newbot`. Choose a name, for example `Domroy Alerts`, and a username that ends in `bot`.
2. BotFather sends a token. **It is a password for the bot: never put it in chat, an issue or Git.** If it leaks, send `/token` to BotFather for a new one.
3. On Render: **domroy-api > Environment**, add `TELEGRAM_BOT_TOKEN` with the token, and save. Render restarts the API, and the API registers its own address with Telegram. The website needs no change.
4. Check: sign in on the website, choose a shop type and an area, press **Alert me on Telegram**, then **Connect Telegram**, then **Start**. The bot answers with your alerts and how many places are there now. `/test` shows an example with a real place.

Without a token, the button is hidden and everything else works. The steps for the database and Render are in `07_deploy.md`.

## What counts as new
- The alert remembers every place of the type in its area on the day it is made. After each update of `data/places/final/places.csv`, the API compares the two and announces the places it has never seen, once.
- A place is known if one of its source records is known, or if a place with the same name was within 150 m. A new record for an old shop is therefore not announced. The 150 m is a judgement.
- **New in the data is not the same as newly opened.** Every message says so.
- Property listings are not announced: a room for rent is not a competitor.
- Counts come from `data/places`, like "What is around here". For coffee shops and restaurants the score uses the frozen release, so its count can be different.

- The button is below the competitors on the Explore map, for shop types only. A drawn area has no button.
- Like the score, the radius is measured from the centre of the hexagon, not from the exact point someone tapped.

## When alerts arrive
**Only when the team updates the places data.** Nothing does this automatically yet: run `make raw build market test` in `data/places`, check the reports and merge. The restart after the merge sends the alerts. Overture publishes about once a month.

So before the pitch no real alert will arrive. In a demo, show the first message from the bot, with the real count, and `/test`, which is marked TEST.

## Bot commands
`/alerts` list · `/remove_1` delete the first one · `/test` example · `/stop` disconnect · `/help`

People can also tap: the bot has a menu with **My alerts**, **See an example** and **Help**, and each alert has a button that opens the map. Every shop type has its own emoji, in `backend/src/modules/alerts/emoji.ts`. On a laptop the map is a plain link, because Telegram refuses buttons that open `localhost`.

## Privacy and limits
- Stored: the account id, the Telegram chat id and the alerts. No phone number, name or message text.
- The link that connects a chat works once and for 15 minutes. Only its hash is stored.
- 10 alerts per account. Private chats only.
- The messages are in English for now.
- If sending fails, the API tries again every hour. If someone blocks the bot, the chat is forgotten.

## On a laptop
Make a **second bot** and put its token in `backend/.env`. The API then asks Telegram for messages, so no public address is needed.
