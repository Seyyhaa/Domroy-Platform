import "./config/load-env-file.js";
import { randomBytes } from "node:crypto";
import { createApp, type Accounts } from "./app.js";
import { readEnv } from "./config/env.js";
import { loadOpenData } from "./data/load.js";
import { createDatabase, keepConnecting } from "./db/client.js";
import { personCheck } from "./middleware/person.js";
import { alertService } from "./modules/alerts/service.js";
import { createTelegram } from "./modules/alerts/telegram.js";
import { runAlerts } from "./modules/alerts/worker.js";
import { createAuth } from "./modules/auth/auth.js";
import { createMailer, smtp } from "./modules/mail/mailer.js";
import { createThida } from "./modules/thida/setup.js";

const env = readEnv();
const data = await loadOpenData(env.DATA_DIR);

let accounts: Accounts | undefined;
if (env.MONGODB_URI && env.BETTER_AUTH_SECRET) {
  const { client, db } = createDatabase(env.MONGODB_URI);
  void keepConnecting(client);
  const { EMAIL_USER: user, EMAIL_PASSWORD: password, EMAIL_HOST: host, EMAIL_PORT: port } = env;
  const mailer =
    user && password
      ? createMailer(smtp({ host, port, user, password, from: env.EMAIL_FROM ?? user }))
      : undefined;
  if (!mailer) console.warn("EMAIL_USER is not set: password reset and email checks are off.");
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  const google = clientId && clientSecret ? { clientId, clientSecret } : undefined;
  if (!google) {
    console.warn("GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not set: Google sign-in is off.");
  }
  const auth = createAuth({
    client,
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    ipHeader: env.CLIENT_IP_HEADER,
    mailer,
    google,
  });
  const siteUrl = env.BETTER_AUTH_URL;
  accounts = { auth, db, siteUrl, sendsEmail: mailer !== undefined };
  if (env.TELEGRAM_BOT_TOKEN) {
    const telegram = createTelegram(env.TELEGRAM_BOT_TOKEN);
    accounts.alerts = alertService({ db, data, telegram, siteUrl });
    runAlerts(accounts.alerts, telegram, env.RENDER_EXTERNAL_URL);
  } else {
    console.warn("TELEGRAM_BOT_TOKEN is not set: Telegram alerts are off.");
  }
} else {
  console.warn("MONGODB_URI is not set: accounts and listings are off, the open data works.");
}

const thida = createThida(env, data, accounts?.db);
const limits = { ipHeader: env.CLIENT_IP_HEADER };
const { TURNSTILE_SITE_KEY: siteKey, TURNSTILE_SECRET_KEY: secretKey } = env;
if (!siteKey) console.warn("TURNSTILE_SITE_KEY is not set: only simple bots are kept out.");
const person = personCheck({
  secret: env.BETTER_AUTH_SECRET ?? randomBytes(32).toString("hex"),
  siteUrl: env.BETTER_AUTH_URL,
  ipHeader: env.CLIENT_IP_HEADER,
  turnstile: siteKey && secretKey ? { siteKey, secretKey } : undefined,
});
createApp({ data, accounts, thida, limits, person, log: true }).listen(env.PORT, () => {
  console.log(`Domroy API listening on http://localhost:${env.PORT}`);
});
