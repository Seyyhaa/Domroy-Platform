import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Express } from "express";
import { Assistant } from "./chat/reply.js";
import { openDatabase, type Database } from "./db/open.js";
import { handleErrors, notFound } from "./http/errors.js";
import { cors } from "./http/middleware.js";
import { PhotoStore } from "./listings/photos.js";
import { ListingRepo } from "./listings/repo.js";
import { activityRoutes } from "./routes/activity.js";
import { areaRoutes } from "./routes/areas.js";
import { chatRoutes } from "./routes/chat.js";
import { listingRoutes } from "./routes/listings.js";

export interface AppOptions {
  db?: Database;
  uploadsDir?: string;
  corsOrigins?: string[];
}

/**
 * Builds the Express app without starting a server,
 * so tests can call it directly. With no options it uses an empty database in memory.
 */
export function createApp({
  db = openDatabase(),
  uploadsDir = join(tmpdir(), "domroy-uploads"),
  corsOrigins = [],
}: AppOptions = {}): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use(cors(corsOrigins));

  /* Pictures. The sample photos never change, and every uploaded photo has a name of its own. */
  const pictures = { index: false, maxAge: "7d", fallthrough: false } as const;
  app.use("/img", express.static(fileURLToPath(new URL("../seed/img", import.meta.url)), pictures));
  app.use("/uploads", express.static(uploadsDir, pictures));

  /* Listings carry up to four photos in the request. Everything else is small. */
  app.use("/api/listings", express.json({ limit: "12mb" }));
  app.use(express.json({ limit: "20kb" }));

  // Used by the hosting provider and the team to check the API is up.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  const listings = new ListingRepo(db);
  app.use("/api", areaRoutes(db));
  app.use("/api", listingRoutes(listings, new PhotoStore(uploadsDir)));
  app.use("/api", activityRoutes(db, listings));
  app.use("/api", chatRoutes(new Assistant(db, listings)));

  app.use(notFound);
  app.use(handleErrors);
  return app;
}
