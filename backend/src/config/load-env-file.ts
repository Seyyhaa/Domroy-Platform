import { existsSync } from "node:fs";

/** Loads backend/.env on a developer's machine. Hosts set real variables instead. */
if (existsSync(".env")) process.loadEnvFile(".env");
