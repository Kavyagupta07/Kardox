import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "../lib/errors.js";

export function notFound(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: "not_found",
      message: `No route for ${req.method} ${req.path}`,
      requestId: req.requestId,
    },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let apiError: ApiError;
  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof ZodError) {
    apiError = ApiError.fromZod(err);
  } else {
    // Log server-side, but never leak internal details to the client.
    console.error(`[${req.requestId}]`, err);
    apiError = new ApiError(500, "internal_error", "Something went wrong on our side.");
  }

  res.status(apiError.status).json({
    error: {
      code: apiError.code,
      message: apiError.message,
      requestId: req.requestId,
      details: apiError.details,
    },
  });
}
