import { Router } from "express";
import { asyncHandler } from "../lib/http.js";
import { createSession } from "../services/auth.js";
import { DEMO_EMAIL, DEMO_PASSWORD, ensureDemoUser } from "../services/seed.js";
import type { Store } from "../store/store.js";

/** Development-only helper routes. Never mounted in production. */
export function devRouter(store: Store): Router {
  const router = Router();

  router.post(
    "/demo-login",
    asyncHandler(async (_req, res) => {
      const { userId, created } = await ensureDemoUser(store);
      const { token } = createSession(store, userId);
      const db = store.read();
      const user = db.users.find((u) => u.id === userId)!;
      res.json({
        token,
        created,
        user: {
          id: user.id,
          email: user.email,
          verified: true,
          preferences: db.preferences.find((p) => p.userId === userId) ?? null,
        },
        credentials: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
      });
    }),
  );

  return router;
}
