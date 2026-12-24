import { readFileSync } from "node:fs";
import path from "node:path";
import { loadOpenData } from "../../src/data/load.js";

export const dataDir = path.resolve(import.meta.dirname, "../../../data");
export const openData = await loadOpenData(dataDir);

/** Reads a frozen file directly, so tests do not trust the loader they are testing. */
export const frozen = (file: string): unknown =>
  JSON.parse(readFileSync(path.join(dataDir, file), "utf8"));
