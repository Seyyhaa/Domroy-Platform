import { Router } from "express";
import { z } from "zod";
import type { OpenData } from "../../data/load.js";
import { hexId } from "../../data/params.js";
import { HttpError, parse } from "../../middleware/errors.js";
import { analyzeHex, verticals, type Vertical } from "../infrastructure/service.js";

type Evidence = NonNullable<ReturnType<typeof analyzeHex>>;
const count = (n: number) => n.toLocaleString("en-US");

/** Fixed sentences filled with the frozen numbers. */
export function templateText(evidence: Evidence, vertical: Vertical): string[] {
  const { newly_reached, nearest } = evidence[vertical];
  const place = vertical === "clinic" ? "clinic or hospital" : "school";
  const one = newly_reached === 1;
  const people = vertical === "clinic" ? (one ? "person" : "people") : one ? "child" : "children";
  const closest = nearest[0];
  const text = [
    newly_reached > 0
      ? `A new ${vertical} here would bring about ${count(newly_reached)} more ${people} within 1 km of a ${place}.`
      : `A new ${vertical} here would bring no more ${people} within 1 km of a ${place}, according to our data.`,
  ];
  if (closest) {
    const name = closest.name ?? `a ${closest.type ?? vertical} without a published name`;
    text.push(
      `The nearest one in our data is ${name}, ${count(closest.distance_m)} m away in a straight line.`,
    );
  }
  return text;
}

export function explainRoutes(data: OpenData) {
  const router = Router();

  router.get("/explain", (req, res) => {
    const query = parse(
      z.strictObject({
        engine: z.literal("infrastructure"),
        vertical: z.enum(verticals),
        id: hexId,
      }),
      req.query,
    );
    const evidence = analyzeHex(data, query.id, "1000");
    if (!evidence) throw new HttpError(404, "no_data", "There is no data for this hexagon.");
    res.json({ evidence, text: templateText(evidence, query.vertical), written_by: "template" });
  });

  return router;
}
