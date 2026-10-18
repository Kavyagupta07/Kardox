import { ZodError } from "zod";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown): ApiError {
    return new ApiError(400, "bad_request", message, details);
  }

  static unauthorized(message = "Not authenticated"): ApiError {
    return new ApiError(401, "unauthorized", message);
  }

  static forbidden(message = "Not allowed"): ApiError {
    return new ApiError(403, "forbidden", message);
  }

  static notFound(message = "Not found"): ApiError {
    return new ApiError(404, "not_found", message);
  }

  static conflict(message: string): ApiError {
    return new ApiError(409, "conflict", message);
  }

  static tooManyRequests(message = "Too many requests"): ApiError {
    return new ApiError(429, "rate_limited", message);
  }

  static fromZod(error: ZodError): ApiError {
    return new ApiError(422, "validation_error", "Some fields need attention.", {
      issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
}
