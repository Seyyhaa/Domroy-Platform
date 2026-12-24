import type { RequestHandler } from "express";

/** One JSON line per request. Queries, bodies and headers are left out on purpose. */
export const requestLog: RequestHandler = (req, res, next) => {
  const start = performance.now();
  const { path } = req;
  res.on("finish", () => {
    const ms = Math.round(performance.now() - start);
    console.log(
      JSON.stringify({ level: "info", method: req.method, path, status: res.statusCode, ms }),
    );
  });
  next();
};
