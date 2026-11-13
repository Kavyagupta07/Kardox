import { Router } from "express";
import type { DataConsent } from "@afi/shared-types";
import { consentRequestSchema } from "@afi/validation";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import { STATEMENT_IMPORT_PURPOSE } from "../legal/documents.js";
import type { makeRequireAuth } from "../middleware/auth.js";
import type { ProviderRegistry } from "../providers/index.js";
import { audit } from "../services/audit.js";
import { expireIfDue, IllegalConsentTransition, transitionConsent } from "../services/consent.js";
import type { Store } from "../store/store.js";

/**
 * Data-connection consent (CONS-1, CONS-3). Separate from terms and the
 * privacy notice: own table, own screens, own audit events.
 */
export function dataConsentsRouter(store: Store, providers: ProviderRegistry, requireAuth: ReturnType<typeof makeRequireAuth>): Router {
  const router = Router();
  router.use(requireAuth);

  const mine = (userId: string): DataConsent[] => {
    const now = new Date().toISOString();
    const expired: string[] = [];
    const list = store.update((db) => {
      const own = db.dataConsents.filter((c) => c.userId === userId);
      for (const c of own) if (expireIfDue(c, now)) expired.push(c.id);
      return own;
    });
    for (const id of expired) audit(store, { actor: userId, action: "consent.expired", target: id, requestId: "lazy-expiry" });
    return [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  };

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      res.json({ consents: mine(req.userId!) });
    }),
  );

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const input = consentRequestSchema.parse(req.body ?? {});
      const today = new Date();
      const yearAgo = new Date(today.getTime() - 365 * 86_400_000);
      const result = await providers(input.provider).createConsentRequest({
        userId: req.userId!,
        purpose: STATEMENT_IMPORT_PURPOSE,
        dataTypes: ["transactions"],
        dataFrom: input.dataFrom ?? yearAgo.toISOString().slice(0, 10),
        dataTo: input.dataTo ?? today.toISOString().slice(0, 10),
        frequency: "on_demand",
        validityDays: input.validityDays,
      });
      audit(store, { actor: req.userId!, action: "consent.requested", target: result.consent.id, requestId: req.requestId });
      res.status(201).json(result);
    }),
  );

  const move = (action: "approve" | "reject" | "revoke") =>
    asyncHandler(async (req, res) => {
      const to = action === "approve" ? "active" : action === "reject" ? "rejected" : "revoked";
      const now = new Date().toISOString();
      const result = store.update((db) => {
        const consent = db.dataConsents.find((c) => c.id === req.params.id && c.userId === req.userId);
        if (!consent) return { error: "not_found" as const };
        // In-app approval only exists for the manual/CSV provider; AA approval arrives via the provider callback.
        if (action !== "revoke" && consent.provider !== "manual_csv") return { error: "provider" as const };
        expireIfDue(consent, now);
        try {
          transitionConsent(consent, to, now, "user");
          return { consent };
        } catch (err) {
          if (err instanceof IllegalConsentTransition) return { error: "illegal" as const, from: err.from };
          throw err;
        }
      });
      if ("error" in result) {
        if (result.error === "not_found") throw ApiError.notFound("Consent not found");
        if (result.error === "provider") throw ApiError.badRequest("This consent is approved through your account aggregator.");
        audit(store, { actor: req.userId!, action: `consent.${action}`, target: req.params.id!, requestId: req.requestId, result: "denied" });
        throw new ApiError(409, "illegal_transition", `A ${result.from} consent cannot be ${action === "approve" ? "approved" : `${action}d`}.`);
      }
      audit(store, { actor: req.userId!, action: `consent.${to}`, target: result.consent.id, requestId: req.requestId });
      res.json(result.consent);
    });

  router.post("/:id/approve", move("approve"));
  router.post("/:id/reject", move("reject"));
  router.post("/:id/revoke", move("revoke"));

  return router;
}
