import { Router } from "express";
import { z } from "zod";
import { runScenario } from "@afi/scenario-engine";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import { audit } from "../services/audit.js";
import { buildSnapshot } from "../services/profile.js";
import type { Store } from "../store/store.js";
import type { StoredDecision } from "../store/db.js";

const createSchema = z.object({
  type: z.enum(["affordability", "cash_vs_loan", "buy_now_vs_wait", "goal_contribution", "expense_change"]),
  question: z.string().trim().max(300).optional(),
  params: z.record(z.unknown()),
});

export function decisionsRouter(
  store: Store,
  requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const stored = store.read().decisions[req.userId!] ?? [];
      const decisions = [...stored].map((d) => d.result).reverse().slice(0, 50);
      res.json({ decisions });
    }),
  );

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const input = createSchema.parse(req.body);
      const snapshot = buildSnapshot(store, req.userId!);

      let result;
      try {
        result = runScenario({
          snapshot,
          type: input.type,
          params: input.params,
          question: input.question,
          options: { decisionId: "", now: new Date() },
        });
      } catch (err) {
        if (err instanceof z.ZodError) throw ApiError.fromZod(err);
        throw err;
      }
      result = { ...result, decisionId: result.decisionId || `dec_${Date.now().toString(36)}` };

      const stored: StoredDecision = {
        result,
        request: { type: input.type, params: input.params },
      };
      store.update((db) => {
        if (!db.decisions[req.userId!]) db.decisions[req.userId!] = [];
        db.decisions[req.userId!]!.push(stored);
        if (db.decisions[req.userId!]!.length > 200) {
          db.decisions[req.userId!] = db.decisions[req.userId!]!.slice(-200);
        }
      });
      audit(store, { actor: req.userId!, action: "decision.create", target: result.decisionId, requestId: req.requestId });
      res.status(201).json(result);
    }),
  );

  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const stored = (store.read().decisions[req.userId!] ?? []).find(
        (d) => d.result.decisionId === req.params.id,
      );
      if (!stored) throw ApiError.notFound("Analysis not found");
      res.json(stored.result);
    }),
  );

  router.post(
    "/:id/recalculate",
    asyncHandler(async (req, res) => {
      const stored = (store.read().decisions[req.userId!] ?? []).find(
        (d) => d.result.decisionId === req.params.id,
      );
      if (!stored) throw ApiError.notFound("Analysis not found");

      const override = z.object({ params: z.record(z.unknown()).optional() }).parse(req.body ?? {});
      const params = { ...stored.request.params, ...(override.params ?? {}) };
      const snapshot = buildSnapshot(store, req.userId!);

      const recomputed = runScenario({
        snapshot,
        type: stored.request.type,
        params,
        question: stored.result.question,
        options: { decisionId: stored.result.decisionId, now: new Date() },
      });

      store.update((db) => {
        const items = db.decisions[req.userId!] ?? [];
        const index = items.findIndex((d) => d.result.decisionId === req.params.id);
        if (index >= 0) items[index] = { result: recomputed, request: { type: stored.request.type, params } };
      });
      audit(store, { actor: req.userId!, action: "decision.recalculate", target: recomputed.decisionId, requestId: req.requestId });
      res.json(recomputed);
    }),
  );

  return router;
}
