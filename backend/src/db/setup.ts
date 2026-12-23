import { loadEnv, readConfig } from "../config.js";
import { openDatabase } from "./open.js";
import { seed } from "./seed.js";

/** npm run db:setup: creates or updates the tables, then loads the sample data. */
loadEnv();
const { databaseFile } = readConfig();
const db = openDatabase(databaseFile);
const counts = seed(db);
db.close();
console.log(
  `Database ready at ${databaseFile}: ${counts.areas} areas, ${counts.scores} area scores, ${counts.listings} sample listings.`,
);
