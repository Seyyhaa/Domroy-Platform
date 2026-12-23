import type { ErrorRequestHandler, RequestHandler } from "express";

/** An error the client can act on. Anything else becomes a plain 500 with no details. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (req) => {
  throw new ApiError(404, "not_found", `No such address: ${req.method} ${req.path}`);
};

export const handleErrors: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);
  const known = toApiError(error);
  if (known.status >= 500) console.error(error);
  res.status(known.status).json({
    error: {
      code: known.code,
      message: known.message,
      ...(known.fields && { fields: known.fields }),
    },
  });
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const type = (error as { type?: string } | null)?.type;
  if (type === "entity.parse.failed")
    return new ApiError(400, "bad_json", "The request body isn't valid JSON");
  if (type === "entity.too.large")
    return new ApiError(413, "too_large", "The request is too large");
  const status = (error as { status?: number } | null)?.status;
  if (status === 404) return new ApiError(404, "not_found", "File not found");
  if (status && status >= 400 && status < 500)
    return new ApiError(status, "bad_request", "The request couldn't be read");
  return new ApiError(500, "server_error", "Something went wrong on the server");
}
