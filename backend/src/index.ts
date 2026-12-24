import "./config/load-env-file.js";
import { createApp, type Accounts } from "./app.js";
import { readEnv } from "./config/env.js";
import { loadOpenData } from "./data/load.js";
import { createDatabase, keepConnecting } from "./db/client.js";
import { createAuth } from "./modules/auth/auth.js";

const env = readEnv();
const data = await loadOpenData(env.DATA_DIR);

let accounts: Accounts | undefined;
if (env.MONGODB_URI && env.BETTER_AUTH_SECRET) {
  const { client, db } = createDatabase(env.MONGODB_URI);
  void keepConnecting(client);
  const auth = createAuth({
    client,
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    ipHeader: env.CLIENT_IP_HEADER,
  });
  accounts = { auth, db, siteUrl: env.BETTER_AUTH_URL };
} else {
  console.warn("MONGODB_URI is not set: accounts and listings are off, the open data works.");
}

createApp({ data, accounts, log: true }).listen(env.PORT, () => {
  console.log(`Domroy API listening on http://localhost:${env.PORT}`);
});
