import { toNodeHandler } from "better-auth/node";
import compression from "compression";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Db } from "mongodb";
import type { OpenData } from "./data/load.js";
import { errorHandler, HttpError, notFound } from "./middleware/errors.js";
import { contactLimits, visitorLimits, type VisitorLimits } from "./middleware/limits.js";
import { requestLog } from "./middleware/log.js";
import type { PersonCheck } from "./middleware/person.js";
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
  /** On when there is an email service. New listings then need a confirmed email address. */
  sendsEmail?: boolean;
  /** Only when there is a Telegram bot. */
  alerts?: Alerts;
};
export type AppOptions = {
  data: OpenData;
  accounts?: Accounts;
  /** Only when there is a key for the language model. */
  thida?: ThidaOptions;
  /** Always on for the real server. Tests leave it out, because they all share one address. */
  limits?: VisitorLimits;
  /** Keeps bots out of accounts, contacts, listings and Thida. Always on for the real server. */
  person?: PersonCheck;
  log?: boolean;
};

/**
 * Builds the Express app without starting a server,
 * so tests can call it directly with Supertest.
 */
export function createApp(options: AppOptions): Express {
  const { data, accounts, thida, limits, person, log = false } = options;
  const app = express();
  app.use(helmet());
  app.use(compression());
  if (log) app.use(requestLog);
  // Before everything that costs work, such as sign-in, the database and reading large bodies.
  if (limits) app.use(visitorLimits(limits, person?.idOf));
  if (person) app.use(person.guard);
  // Sign-in reads the raw request, so it has to come before express.json().
  if (accounts) app.all("/api/auth/*splat", toNodeHandler(accounts.auth));
  // Telegram's messages can be larger than the limit for everyone else.
  if (accounts?.alerts) app.use("/api/telegram/webhook", telegramWebhook(accounts.alerts));
  app.put("/api/listings/:id/photos", express.json({ limit: PHOTO_BODY_LIMIT }));
  app.use(express.json({ limit: "20kb" }));
  if (person) app.use("/api", person.router);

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
    thidaRoutes(thida, person?.idOf),
  );

  if (accounts) {
    const { auth, db, siteUrl, alerts, sendsEmail = false } = accounts;
    app.use("/api", sameOrigin(siteUrl));
    // Answers about people are never kept by a browser or a server in between.
    app.use("/api", (_req, res, next) => {
      res.set("Cache-Control", "no-store");
      next();
    });
    const listingOptions = {
      contactLimits: limits && contactLimits(limits),
      needsConfirmedEmail: sendsEmail,
    };
    app.use(
      "/api",
      accountRoutes(auth, sendsEmail),
      marketplaceRoutes(auth, db, data.sangkatShapes, listingOptions),
    );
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
