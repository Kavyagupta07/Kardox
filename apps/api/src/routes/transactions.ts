import { Router } from "express";
import { z } from "zod";
import { transactionSchema } from "@afi/validation";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import { newId } from "../lib/ids.js";
import { audit } from "../services/audit.js";
import type { Store } from "../store/store.js";

const patchSchema = z.object({
  category: z.string().trim().min(1).max(60).optional(),
  reviewStatus: z.enum(["confirmed", "needs_review", "corrected"]).optional(),
  description: z.string().trim().min(1).max(140).optional(),
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  category: z.string().optional(),
  reviewStatus: z.enum(["confirmed", "needs_review", "corrected"]).optional(),
});

export function transactionsRouter(
  store: Store,
  requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const query = listQuery.parse(req.query);
      let items = store.read().transactions[req.userId!] ?? [];
      if (query.category) items = items.filter((t) => t.category === query.category);
      if (query.reviewStatus) items = items.filter((t) => t.reviewStatus === query.reviewStatus);
      items = [...items].sort((a, b) => (a.date < b.date ? 1 : -1));

      const total = items.length;
      const start = (query.page - 1) * query.pageSize;
      const page = items.slice(start, start + query.pageSize);

      res.json({
        items: page,
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      });
    }),
  );

  router.get(
    "/categories",
    asyncHandler(async (req, res) => {
      const items = store.read().transactions[req.userId!] ?? [];
      const categories = Array.from(new Set(items.map((t) => t.category))).sort();
      res.json({ categories });
    }),
  );

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const input = transactionSchema.parse(req.body);
      const transaction = {
        id: newId("txn"),
        userId: req.userId!,
        ...input,
        source: "manual" as const,
        reviewStatus: "confirmed" as const,
      };
      store.update((db) => {
        if (!db.transactions[req.userId!]) db.transactions[req.userId!] = [];
        db.transactions[req.userId!]!.push(transaction);
      });
      audit(store, { actor: req.userId!, action: "transaction.create", target: transaction.id, requestId: req.requestId });
      res.status(201).json(transaction);
    }),
  );

  router.patch(
    "/:id",
    asyncHandler(async (req, res) => {
      const input = patchSchema.parse(req.body);
      const updated = store.update((db) => {
        const items = db.transactions[req.userId!] ?? [];
        const txn = items.find((t) => t.id === req.params.id);
        if (!txn) return null;
        Object.assign(txn, input);
        if (input.category) txn.reviewStatus = "corrected";
        return txn;
      });
      if (!updated) throw ApiError.notFound("Transaction not found");
      audit(store, { actor: req.userId!, action: "transaction.update", target: updated.id, requestId: req.requestId });
      res.json(updated);
    }),
  );

  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      const removed = store.update((db) => {
        const items = db.transactions[req.userId!] ?? [];
        const index = items.findIndex((t) => t.id === req.params.id);
        if (index === -1) return false;
        items.splice(index, 1);
        return true;
      });
      if (!removed) throw ApiError.notFound("Transaction not found");
      res.status(204).end();
    }),
  );

  return router;
}
