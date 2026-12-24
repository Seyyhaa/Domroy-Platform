import { z } from "zod";

// An empty text would otherwise turn into the number 0.
const numeric = z.string().trim().min(1, "a number is needed").pipe(z.coerce.number());

export const latitude = numeric.pipe(z.number().min(-90).max(90));
export const longitude = numeric.pipe(z.number().min(-180).max(180));
export const radius = z.enum(["500", "1000", "2000"]);
export const hexId = z.string().regex(/^88[0-9a-f]{13}$/, "not a hexagon id");
export const queryNumber = numeric.pipe(z.number().nonnegative());
export const limit = (fallback: number, max: number) =>
  numeric.pipe(z.number().int().min(1).max(max)).default(fallback);
