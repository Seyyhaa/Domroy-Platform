import { Router, type Request } from "express";
import { z } from "zod";
import { hexId } from "../../data/params.js";
import { HttpError, parse } from "../../middleware/errors.js";
import { limitRequests, personKey, visitorKey } from "../../middleware/limits.js";
import { sameOrigin } from "../../middleware/origin.js";
import type { Thida } from "./service.js";

export type ThidaOptions = {
  thida: Thida;
  siteUrl: string;
  ipHeader: string;
  /** Questions one person may ask in a minute and in a day, and everyone together in a minute. */
  limits?: { minute: number; day: number; everyone: number };
};

const question = z.strictObject({
  question: z.string().trim().min(1).max(300),
  language: z.enum(["en", "km"]),
  hex_id: hexId.nullable().default(null),
  history: z
    .array(z.strictObject({ from: z.enum(["you", "thida"]), text: z.string().min(1).max(600) }))
    .max(6)
    .default([])
    // The conversation has to start with the visitor.
    .transform((all) => all.slice(all.findIndex((m) => m.from === "you")))
    .transform((all) => (all[0]?.from === "you" ? all : [])),
});

const MINUTE = 60_000;
const message = "That was a lot of questions. Please wait a little.";

/** Thida's answers from the language model. Without a key, the website uses its fixed rules. */
export function thidaRoutes(
  options?: ThidaOptions,
  personOf: (req: Request) => string | undefined = () => undefined,
) {
  const router = Router();
  router.get("/thida", (_req, res) => {
    res.json({
      ai: options !== undefined,
      provider: options?.thida.provider ?? null,
      model: options?.thida.model ?? null,
    });
  });
  if (!options) {
    router.post("/thida", () => {
      throw new HttpError(503, "no_ai", "Thida's AI is not turned on.");
    });
    return router;
  }

  const { thida, siteUrl, ipHeader, limits = { minute: 6, day: 60, everyone: 30 } } = options;
  const network = visitorKey(ipHeader);
  const visitor = (req: Request) => personKey(req, personOf, network);
  const limit = (windowMs: number, max: number, key: (req: Request) => string) =>
    limitRequests({ windowMs, max, key, message });

  router.post(
    "/thida",
    sameOrigin(siteUrl),
    limit(MINUTE, limits.minute, visitor),
    limit(24 * 60 * MINUTE, limits.day, visitor),
    limit(MINUTE, limits.everyone, () => "everyone"),
    async (req, res) => {
      res.json(await thida.answer(parse(question, req.body)));
    },
  );
  return router;
}
