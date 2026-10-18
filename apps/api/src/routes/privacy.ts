import { Router } from "express";
import { asyncHandler } from "../lib/http.js";
import { newId } from "../lib/ids.js";
import { audit } from "../services/audit.js";
import { buildSnapshot, getProfile } from "../services/profile.js";
import type { Store } from "../store/store.js";

export function privacyRouter(
  store: Store,
  requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/export",
    asyncHandler(async (req, res) => {
      const db = store.read();
      const userId = req.userId!;
      const user = db.users.find((u) => u.id === userId);
      audit(store, { actor: userId, action: "privacy.export", target: userId, requestId: req.requestId });

      res.setHeader("content-disposition", `attachment; filename="kardox-export-${userId}.json"`);
      res.json({
        exportedAt: new Date().toISOString(),
        user: user ? { id: user.id, email: user.email, verifiedAt: user.verifiedAt, createdAt: user.createdAt } : null,
        preferences: db.preferences.find((p) => p.userId === userId) ?? null,
        consents: db.consents.filter((c) => c.userId === userId),
        profile: getProfile(store, userId),
        snapshot: buildSnapshot(store, userId),
        transactions: db.transactions[userId] ?? [],
        decisions: db.decisions[userId] ?? [],
      });
    }),
  );

  router.get(
    "/consents",
    asyncHandler(async (req, res) => {
      res.json({ consents: store.read().consents.filter((c) => c.userId === req.userId) });
    }),
  );

  router.post(
    "/consents/:id/revoke",
    asyncHandler(async (req, res) => {
      const updated = store.update((db) => {
        const consent = db.consents.find(
          (c) => c.id === req.params.id && c.userId === req.userId,
        );
        if (!consent) return null;
        consent.revokedAt = new Date().toISOString();
        return consent;
      });
      if (!updated) {
        res.status(404).json({ error: { code: "not_found", message: "Consent record not found", requestId: req.requestId } });
        return;
      }
      audit(store, { actor: req.userId!, action: "privacy.consent_revoke", target: updated.id, requestId: req.requestId });
      res.json(updated);
    }),
  );

  router.post(
    "/deletion-request",
    asyncHandler(async (req, res) => {
      const request = {
        id: newId("del"),
        userId: req.userId!,
        requestedAt: new Date().toISOString(),
        status: "pending" as const,
      };
      store.update((db) => {
        db.deletionRequests.push(request);
      });
      audit(store, { actor: req.userId!, action: "privacy.deletion_request", target: request.id, requestId: req.requestId });
      res.status(202).json({
        ...request,
        message:
          "Your deletion request has been recorded. In this prototype it is logged and queued; a production system would verify identity, honour legal retention duties, then erase or anonymise your data and confirm.",
      });
    }),
  );

  return router;
}
