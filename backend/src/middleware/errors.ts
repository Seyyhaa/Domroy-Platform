import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";

/** An error that is safe to show to the person using the app. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Checks a query or body, and turns a problem into a 400 with a readable message. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const message = result.error.issues
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
  throw new HttpError(400, "invalid_input", message);
}

export const notFound: RequestHandler = () => {
  throw new HttpError(404, "not_found", "There is nothing at this address.");
};

const statusOf = (error: unknown) => {
  if (typeof error !== "object" || error === null || !("status" in error)) return 500;
  return typeof error.status === "number" ? error.status : 500;
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  // Express reports bad JSON and oversized bodies as 4xx errors.
  const status = statusOf(error);
  if (status >= 400 && status < 500) {
    res
      .status(status)
      .json({ error: { code: "invalid_request", message: "The request could not be read." } });
    return;
  }
  console.error(JSON.stringify({ level: "error", path: req.path, error: String(error) }));
  res.status(500).json({
    error: { code: "server_error", message: "Something went wrong. Please try again." },
  });
};
