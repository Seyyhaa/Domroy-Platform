import { readFile } from "node:fs/promises";
import type { z } from "zod";

/** Reads a data file and stops with a clear message when it does not have the expected shape. */
export async function readJson<T extends z.ZodType>(file: string, schema: T): Promise<z.infer<T>> {
  const result = schema.safeParse(JSON.parse(await readFile(file, "utf8")));
  if (result.success) return result.data;
  const first = result.error.issues[0];
  throw new Error(`${file} has an unexpected shape at ${first?.path.join(".")}: ${first?.message}`);
}
