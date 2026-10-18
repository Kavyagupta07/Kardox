import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../lib/errors.js";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function clearRateLimits(): void {
  buckets.clear();
}

/**
 * Minimal fixed-window rate limiter. Adequate for a single-instance prototype;
 * a shared store (Redis) would back this in production.
 */
export function rateLimit(options: { windowMs: number; max: number; key?: string }) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const key = `${options.key ?? "global"}:${req.ip}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (bucket.count >= options.max) {
      next(ApiError.tooManyRequests("Too many attempts. Please wait a moment and try again."));
      return;
    }

    bucket.count += 1;
    next();
  };
}
