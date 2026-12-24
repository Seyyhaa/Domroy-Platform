import { z } from "zod";

/** The form every model has to fill in. */
export const reply = z.object({
  in_scope: z.boolean(),
  language: z.enum(["en", "km"]),
  paragraphs: z.array(z.string()),
  map_refs: z.array(z.string()),
});
