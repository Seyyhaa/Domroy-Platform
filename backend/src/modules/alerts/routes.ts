import { createHash, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import { hexId, radius } from "../../data/params.js";
import { HttpError, parse } from "../../middleware/errors.js";
import type { Auth } from "../auth/auth.js";
import { requireUser } from "../auth/guards.js";
import type { AlertArea } from "./area.js";
import type { Alerts } from "./service.js";
import { update } from "./telegram.js";

const newAlert = z
  .strictObject({
    type: z.string(),
    hex_id: hexId.optional(),
    radius: radius.optional(),
    sangkat_id: z.string().optional(),
  })
  .transform((body, ctx): { type: string; area: AlertArea } => {
    const { type, hex_id, radius, sangkat_id } = body;
    if (hex_id && radius && !sangkat_id) return { type, area: { kind: "hex", id: hex_id, radius } };
    if (sangkat_id && !hex_id && !radius)
      return { type, area: { kind: "sangkat", id: sangkat_id } };
    ctx.addIssue({ code: "custom", message: "send hex_id with radius, or sangkat_id" });
    return z.NEVER;
  });

export function alertRoutes(auth: Auth, alerts: Alerts) {
  const router = Router();

  router.get("/alerts", async (req, res) => {
    const user = await requireUser(auth, req);
    res.json(await alerts.state(user.id));
  });

  router.post("/alerts", async (req, res) => {
    const user = await requireUser(auth, req);
    const { type, area } = parse(newAlert, req.body);
    res.status(201).json({ alert: await alerts.create(user.id, type, area) });
  });

  router.delete("/alerts/:id", async (req, res) => {
    const user = await requireUser(auth, req);
    await alerts.remove(user.id, req.params.id);
    res.json({ removed: true });
  });

  router.post("/telegram/link", async (req, res) => {
    const user = await requireUser(auth, req);
    res.status(201).json(await alerts.connectLink(user.id));
  });

  router.delete("/telegram/link", async (req, res) => {
    const user = await requireUser(auth, req);
    await alerts.disconnect(user.id);
    res.json({ connected: false });
  });

  return router;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Receives messages sent to the bot. The secret header proves that they come from Telegram. */
export function telegramWebhook(alerts: Alerts) {
  const router = Router();
  const secret = digest(alerts.webhookSecret);
  router.post(
    "/",
    (req, _res, next) => {
      const sent = digest(req.get("X-Telegram-Bot-Api-Secret-Token") ?? "");
      if (!timingSafeEqual(sent, secret)) {
        throw new HttpError(401, "not_telegram", "This address is only for Telegram.");
      }
      next();
    },
    express.json({ limit: "1mb" }),
    async (req, res) => {
      const message = update.safeParse(req.body);
      // An unknown kind of message still gets a 200, or Telegram would keep sending it.
      if (message.success) await alerts.receive(message.data);
      res.json({ ok: true });
    },
  );
  return router;
}
