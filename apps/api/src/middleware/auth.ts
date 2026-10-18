import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../lib/errors.js";
import type { Store } from "../store/store.js";
import { resolveSession } from "../services/auth.js";

function extractToken(req: Request): string | null {
  const header = req.header("authorization");
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token) return null;
  return token;
}

export function makeRequireAuth(store: Store) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractToken(req);
    if (!token) {
      next(ApiError.unauthorized());
      return;
    }
    const userId = resolveSession(store, token);
    if (!userId) {
      next(ApiError.unauthorized("Your session has expired. Please sign in again."));
      return;
    }
    // Ownership is always derived from the authenticated session, never from
    // a client-supplied id.
    req.userId = userId;
    next();
  };
}
