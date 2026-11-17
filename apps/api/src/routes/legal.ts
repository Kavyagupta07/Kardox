import { Router } from "express";
import type { LegalDocumentKind } from "@afi/shared-types";
import { legalAcceptSchema } from "@afi/validation";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import { newId } from "../lib/ids.js";
import { LEGAL_DOCUMENTS } from "../legal/documents.js";
import type { makeRequireAuth } from "../middleware/auth.js";
import { audit } from "../services/audit.js";
import type { Store } from "../store/store.js";

export function legalStatus(store: Store, userId: string) {
  const accepted = store.read().legalAcceptances.filter((a) => a.userId === userId);
  const kinds = Object.keys(LEGAL_DOCUMENTS) as LegalDocumentKind[];
  return {
    acceptances: accepted,
    outdated: kinds.filter((k) => !accepted.some((a) => a.document === k && a.version === LEGAL_DOCUMENTS[k].version)),
  };
}

export function legalRouter(store: Store, requireAuth: ReturnType<typeof makeRequireAuth>): Router {
  const router = Router();

  /** Public: shown before sign-up (PRIV-1). */
  router.get("/documents", (_req, res) => {
    res.json({ documents: Object.values(LEGAL_DOCUMENTS) });
  });

  router.get(
    "/status",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json(legalStatus(store, req.userId!));
    }),
  );

  /** Re-acceptance after a notice changes. */
  router.post(
    "/accept",
    requireAuth,
    asyncHandler(async (req, res) => {
      const input = legalAcceptSchema.parse(req.body);
      const current = LEGAL_DOCUMENTS[input.document];
      if (input.version !== current.version) {
        throw new ApiError(409, "notice_outdated", "A newer version of this document is available. Please review it again.");
      }
      const acceptance = { id: newId("legal"), userId: req.userId!, document: input.document, version: input.version, acceptedAt: new Date().toISOString() };
      store.update((db) => {
        db.legalAcceptances.push(acceptance);
      });
      audit(store, { actor: req.userId!, action: `legal.accept_${input.document}`, target: acceptance.id, requestId: req.requestId });
      res.status(201).json(acceptance);
    }),
  );

  return router;
}
