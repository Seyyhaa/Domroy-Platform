import { toNodeHandler } from "better-auth/node";
import compression from "compression";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Db } from "mongodb";
import type { OpenData } from "./data/load.js";
import { errorHandler, HttpError, notFound } from "./middleware/errors.js";
import { limitRequests, visitorFrom } from "./middleware/limit.js";
import { requestLog } from "./middleware/log.js";
import { sameOrigin } from "./middleware/origin.js";
import type { Auth } from "./modules/auth/auth.js";
import { alertRoutes, telegramWebhook } from "./modules/alerts/routes.js";
import type { Alerts } from "./modules/alerts/service.js";
import { accountRoutes } from "./modules/auth/routes.js";
import { businessRoutes } from "./modules/business/routes.js";
import { explainRoutes } from "./modules/explain/routes.js";
import { infrastructureRoutes } from "./modules/infrastructure/routes.js";
import { marketplaceRoutes } from "./modules/marketplace/routes.js";
import { openDataRoutes } from "./modules/open-data/routes.js";
import { thidaRoutes, type ThidaOptions } from "./modules/thida/routes.js";
import { PHOTO_BODY_LIMIT } from "./modules/marketplace/schema.js";

/** Accounts and listings need a database. The map and scores do not. */
export type Accounts = {
  auth: Auth;
  db: Db;
  siteUrl: string;
  /** The header with the visitor's address. */
  ipHeader?: string;
  /** Saves, edits and deletes that one visitor may do in a minute. */
  changesPerMinute?: number;
  /** Only when there is a Telegram bot. */
  alerts?: Alerts;
};
export type AppOptions = {
  data: OpenData;
  accounts?: Accounts;
  /** Only when there is a key for the language model. */
  thida?: ThidaOptions;
  log?: boolean;
};

/**
 * Builds the Express app without starting a server,
 * so tests can call it directly with Supertest.
 */
export function createApp({ data, accounts, thida, log = false }: AppOptions): Express {
  const app = express();
  // The API sends data, never pages. If a browser opens an answer as a page, nothing in it runs.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          styleSrc: ["'unsafe-inline'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  app.use(compression());
  if (log) app.use(requestLog);
  if (accounts) {
    // Sign-in has no size limit of its own.
    const small = [
      express.json({ limit: "20kb" }),
      express.urlencoded({ limit: "20kb", extended: false }),
    ];
    app.all("/api/auth/*splat", ...small, toNodeHandler(accounts.auth));
  }
  // Telegram's messages can be larger than the limit for everyone else.
  if (accounts?.alerts) app.use("/api/telegram/webhook", telegramWebhook(accounts.alerts));
  app.put("/api/listings/:id/photos", express.json({ limit: PHOTO_BODY_LIMIT }));
  app.use(express.json({ limit: "20kb" }));

  // Used by the hosting provider and the team to check the API is up.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use(
    "/api",
    infrastructureRoutes(data),
    businessRoutes(data),
    explainRoutes(data),
    openDataRoutes(data),
    thidaRoutes(thida),
  );

  if (accounts) {
    const { auth, db, siteUrl, alerts } = accounts;
    const { ipHeader = "x-forwarded-for", changesPerMinute = 60 } = accounts;
    app.use(
      "/api",
      sameOrigin(siteUrl),
      limitRequests({
        windowMs: 60_000,
        max: changesPerMinute,
        key: visitorFrom(ipHeader),
        message: "That was a lot of changes. Please wait a minute.",
        skip: (req) => req.method === "GET" || req.method === "HEAD",
      }),
    );
    app.use("/api", accountRoutes(auth), marketplaceRoutes(auth, db, data.sangkatShapes));
    if (alerts) app.use("/api", alertRoutes(auth, alerts));
    else {
      app.use(["/api/alerts", "/api/telegram"], () => {
        throw new HttpError(503, "no_telegram", "Telegram alerts are not available right now.");
      });
    }
  } else {
    app.use(
      [
        "/api/auth",
        "/api/sign-in-options",
        "/api/me",
        "/api/listings",
        "/api/photos",
        "/api/alerts",
        "/api/telegram",
      ],
      () => {
        throw new HttpError(
          503,
          "no_database",
          "Accounts and listings are not available right now.",
        );
      },
    );
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
