import { Router } from "express";
import { csvImportSchema } from "@afi/validation";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import type { makeRequireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import type { ProviderRegistry } from "../providers/index.js";
import { audit } from "../services/audit.js";
import { deleteImportBatch, importCsv } from "../services/imports.js";
import type { Store } from "../store/store.js";

export function importsRouter(store: Store, providers: ProviderRegistry, requireAuth: ReturnType<typeof makeRequireAuth>): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const batches = store
        .read()
        .importBatches.filter((b) => b.userId === req.userId && b.status === "completed")
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      res.json({ batches });
    }),
  );

  router.post(
    "/csv",
    rateLimit({ windowMs: 60_000, max: 30, key: "import" }),
    asyncHandler(async (req, res) => {
      const input = csvImportSchema.parse(req.body);
      try {
        const result = await importCsv(store, providers, req.userId!, input);
        audit(store, {
          actor: req.userId!,
          action: input.dryRun ? "import.preview" : "import.csv",
          target: result.batch?.id ?? input.consentId,
          requestId: req.requestId,
        });
        res.status(input.dryRun ? 200 : 201).json(result);
      } catch (err) {
        if (err instanceof ApiError) {
          audit(store, {
            actor: req.userId!,
            action: err.code === "consent_inactive" ? "consent.fetch_denied" : "import.rejected",
            target: input.consentId,
            requestId: req.requestId,
            result: "denied",
          });
        }
        throw err;
      }
    }),
  );

  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      const result = deleteImportBatch(store, req.userId!, req.params.id!);
      if (!result) throw ApiError.notFound("Import not found");
      audit(store, { actor: req.userId!, action: "import.delete", target: req.params.id!, requestId: req.requestId });
      res.json(result);
    }),
  );

  return router;
}
