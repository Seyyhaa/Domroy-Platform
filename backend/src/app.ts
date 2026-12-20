import express, { type Express } from "express";

/**
 * Builds the Express app without starting a server,
 * so tests can call it directly with Supertest.
 */
export function createApp(): Express {
  const app = express();
  app.use(express.json());

  // Used by the hosting provider and the team to check the API is up.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  return app;
}
