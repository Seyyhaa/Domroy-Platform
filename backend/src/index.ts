import { createApp } from "./app.js";
import { readEnv } from "./config/env.js";
import { loadOpenData } from "./data/load.js";

const env = readEnv();
const data = await loadOpenData(env.DATA_DIR);

createApp({ data, log: true }).listen(env.PORT, () => {
  console.log(`Domroy API listening on http://localhost:${env.PORT}`);
});
