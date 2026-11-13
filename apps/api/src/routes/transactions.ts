import { Router } from "express";
import { transactionListQuery, transactionPatchSchema, transactionSchema } from "@afi/validation";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import type { makeRequireAuth } from "../middleware/auth.js";
import { audit } from "../services/audit.js";
import { activeTransactions, ingestTransactions } from "../services/ingestion.js";
import type { Store } from "../store/store.js";

export function transactionsRouter(store: Store, requireAuth: ReturnType<typeof makeRequireAuth>): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const q = transactionListQuery.parse(req.query);
      let items = activeTransactions(store, req.userId!);
      if (q.category) items = items.filter((t) => t.category === q.category);
      if (q.direction) items = items.filter((t) => t.direction === q.direction);
      if (q.source) items = items.filter((t) => t.source === q.source);
      if (q.tag) items = items.filter((t) => t.tag === q.tag);
      if (q.importBatchId) items = items.filter((t) => t.importBatchId === q.importBatchId);
      if (q.reviewStatus) items = items.filter((t) => t.reviewStatus === q.reviewStatus);
      items = [...items].sort((a, b) =>
        a.occurredAt === b.occurredAt ? (a.createdAt < b.createdAt ? 1 : -1) : a.occurredAt < b.occurredAt ? 1 : -1,
      );

      const total = items.length;
      const start = (q.page - 1) * q.pageSize;
      res.json({
        items: items.slice(start, start + q.pageSize),
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
      });
    }),
  );

  router.get(
    "/categories",
    asyncHandler(async (req, res) => {
      const categories = Array.from(new Set(activeTransactions(store, req.userId!).map((t) => t.category))).sort();
      res.json({ categories });
    }),
  );

  /** Manual quick-add. Goes through the same ingestion path as CSV (DATA-2). */
  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const input = transactionSchema.parse(req.body);
      const outcome = ingestTransactions(
        store,
        req.userId!,
        [
          {
            occurredAt: input.occurredAt.slice(0, 10),
            amountMinor: input.amountMinor,
            direction: input.direction,
            description: input.description,
            category: input.category,
            tag: input.tag,
            sourceRef: input.clientRef ?? null,
            occurrence: 0,
          },
        ],
        { source: "manual" },
      );
      const created = outcome.inserted[0];
      if (!created) {
        res.status(200).json({ transaction: outcome.duplicates[0], duplicate: true });
        return;
      }
      audit(store, { actor: req.userId!, action: "transaction.create", target: created.id, requestId: req.requestId });
      res.status(201).json({ transaction: created, duplicate: false });
    }),
  );

  router.patch(
    "/:id",
    asyncHandler(async (req, res) => {
      const input = transactionPatchSchema.parse(req.body);
      const updated = store.update((db) => {
        const txn = (db.transactions[req.userId!] ?? []).find((t) => t.id === req.params.id && !t.deletedAt);
        if (!txn) return null;
        if (input.category !== undefined) txn.category = input.category;
        if (input.description !== undefined) txn.description = input.description;
        if (input.tag !== undefined) txn.tag = input.tag;
        if (input.reviewStatus !== undefined) txn.reviewStatus = input.reviewStatus;
        else if (input.category !== undefined) txn.reviewStatus = "corrected";
        txn.updatedAt = new Date().toISOString();
        return txn;
      });
      if (!updated) throw ApiError.notFound("Transaction not found");
      audit(store, { actor: req.userId!, action: "transaction.update", target: updated.id, requestId: req.requestId });
      res.json(updated);
    }),
  );

  /** Soft delete: the dedupe key stays, so re-importing the same file does not bring it back. */
  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      const removed = store.update((db) => {
        const txn = (db.transactions[req.userId!] ?? []).find((t) => t.id === req.params.id && !t.deletedAt);
        if (!txn) return false;
        txn.deletedAt = new Date().toISOString();
        txn.updatedAt = txn.deletedAt;
        return true;
      });
      if (!removed) throw ApiError.notFound("Transaction not found");
      audit(store, { actor: req.userId!, action: "transaction.delete", target: req.params.id!, requestId: req.requestId });
      res.status(204).end();
    }),
  );

  return router;
}
