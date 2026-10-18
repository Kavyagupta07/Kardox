import { Router } from "express";
import { updatePreferencesSchema } from "@afi/validation";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import type { Store } from "../store/store.js";

export function meRouter(store: Store, requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const db = store.read();
      const user = db.users.find((u) => u.id === req.userId);
      if (!user) throw ApiError.notFound("User not found");
      res.json({
        id: user.id,
        email: user.email,
        verified: user.verifiedAt != null,
        preferences: db.preferences.find((p) => p.userId === user.id) ?? null,
      });
    }),
  );

  router.patch(
    "/preferences",
    asyncHandler(async (req, res) => {
      const input = updatePreferencesSchema.parse(req.body);
      const updated = store.update((db) => {
        let prefs = db.preferences.find((p) => p.userId === req.userId);
        if (!prefs) {
          prefs = {
            userId: req.userId!,
            displayName: "Friend",
            profileType: "other",
            language: "en",
            currency: "INR",
            tone: "neutral",
          };
          db.preferences.push(prefs);
        }
        Object.assign(prefs, input);
        return prefs;
      });
      res.json(updated);
    }),
  );

  return router;
}
