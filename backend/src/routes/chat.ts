import { Router } from "express";
import { categoryNames, type Assistant, type ChatRequest } from "../chat/reply.js";
import { rateLimit } from "../http/middleware.js";
import { Fields } from "../http/validate.js";

export function chatRoutes(assistant: Assistant): Router {
  const router = Router();
  router.post("/chat", rateLimit(40), (req, res) => {
    const f = new Fields(req.body);
    const request: ChatRequest = {
      message: f.text("message", { max: 500 }),
      language: f.has("language") ? f.oneOf("language", ["en", "km"]) : "en",
      category: f.has("category") ? f.oneOf("category", Object.keys(categoryNames)) : "coffee",
      context: null,
    };
    const sent = (req.body as { context?: unknown }).context;
    f.done();
    if (sent !== undefined && sent !== null) {
      const c = new Fields(sent);
      request.context = {
        lat: c.number("lat", { min: -90, max: 90 }),
        lng: c.number("lng", { min: -180, max: 180 }),
        radius: c.has("radius") ? c.number("radius", { min: 50, max: 20_000 }) : 1000,
        label: c.has("label") ? c.text("label", { max: 120 }) : "",
      };
      c.done();
    }
    res.json(assistant.reply(request));
  });
  return router;
}
