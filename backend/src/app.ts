import compression from "compression";
import express, { type Express } from "express";
import helmet from "helmet";
import type { OpenData } from "./data/load.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { requestLog } from "./middleware/log.js";
import { businessRoutes } from "./modules/business/routes.js";
import { explainRoutes } from "./modules/explain/routes.js";
import { infrastructureRoutes } from "./modules/infrastructure/routes.js";

export type AppOptions = { data: OpenData; log?: boolean };

/**
 * Builds the Express app without starting a server,
 * so tests can call it directly with Supertest.
 */
export function createApp({ data, log = false }: AppOptions): Express {
  const app = express();
  app.use(helmet());
  app.use(compression());
  if (log) app.use(requestLog);
  app.use(express.json({ limit: "20kb" }));

  // Used by the hosting provider and the team to check the API is up.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api", infrastructureRoutes(data), businessRoutes(data), explainRoutes(data));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
