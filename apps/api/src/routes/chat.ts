import { Router } from "express";
import { chatRequestSchema } from "@afi/validation";
import { asyncHandler } from "../lib/http.js";
import { respond } from "../services/assistant.js";
import type { Store } from "../store/store.js";

export function chatRouter(
  store: Store,
  requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const input = chatRequestSchema.parse(req.body);
      res.json(respond(store, req.userId!, input.message));
    }),
  );

  return router;
}
