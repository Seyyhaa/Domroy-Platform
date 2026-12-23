import { resolve } from "node:path";
import { createApp } from "./app.js";
import { loadEnv, readConfig } from "./config.js";
import { openDatabase } from "./db/open.js";
import { seed } from "./db/seed.js";

loadEnv();
const { port, databaseFile, uploadsDir, corsOrigins } = readConfig();
const db = openDatabase(databaseFile);
seed(db);

const server = createApp({ db, uploadsDir: resolve(uploadsDir), corsOrigins }).listen(
  port,
  (error) => {
    if (error) {
      console.error(`The API couldn't start on port ${port}: ${error.message}`);
      process.exit(1);
    }
    console.log(`Domroy API listening on http://localhost:${port}`);
  },
);

const stop = () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeAllConnections();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
