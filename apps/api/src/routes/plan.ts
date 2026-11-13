import { Router } from "express";
import { simulateSpend } from "@afi/plan-engine";
import { planQuerySchema, planSettingsSchema, planSimulateSchema } from "@afi/validation";
import { asyncHandler } from "../lib/http.js";
import type { makeRequireAuth } from "../middleware/auth.js";
import { audit } from "../services/audit.js";
import { buildPlanInput, getPlanSettings, planForToday, resolveToday } from "../services/plan.js";
import type { Store } from "../store/store.js";

export function planRouter(store: Store, requireAuth: ReturnType<typeof makeRequireAuth>): Router {
  const router = Router();
  router.use(requireAuth);

  /** Today's safe-to-spend with full trace and "why did it change". */
  router.get(
    "/today",
    asyncHandler(async (req, res) => {
      const { date } = planQuerySchema.parse(req.query);
      res.json(planForToday(store, req.userId!, resolveToday(date)));
    }),
  );

  router.get(
    "/settings",
    asyncHandler(async (req, res) => {
      res.json(getPlanSettings(store, req.userId!));
    }),
  );

  router.put(
    "/settings",
    asyncHandler(async (req, res) => {
      const input = planSettingsSchema.parse(req.body);
      store.update((db) => {
        db.planSettings[req.userId!] = { savingsTargetMinor: input.savingsTargetMinor };
      });
      audit(store, { actor: req.userId!, action: "plan.settings_update", target: req.userId!, requestId: req.requestId });
      res.json(getPlanSettings(store, req.userId!));
    }),
  );

  /** On-demand "Can I afford this?" against the same engine and data. Nothing is stored. */
  router.post(
    "/simulate",
    asyncHandler(async (req, res) => {
      const input = planSimulateSchema.parse(req.body);
      const today = resolveToday(input.date);
      res.json(simulateSpend(buildPlanInput(store, req.userId!, today), { amountMinor: input.amountMinor, tag: input.tag ?? null }));
    }),
  );

  return router;
}
