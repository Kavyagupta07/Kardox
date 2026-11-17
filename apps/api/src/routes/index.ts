import { Router } from "express";
import { config } from "../config.js";
import { makeRequireAuth } from "../middleware/auth.js";
import type { Store } from "../store/store.js";
import { makeProviderRegistry, type ProviderRegistry } from "../providers/index.js";
import { authRouter } from "./auth.js";
import { dataConsentsRouter } from "./dataConsents.js";
import { importsRouter } from "./imports.js";
import { legalRouter } from "./legal.js";
import { planRouter } from "./plan.js";
import { chatRouter } from "./chat.js";
import { dashboardRouter } from "./dashboard.js";
import { decisionsRouter } from "./decisions.js";
import { devRouter } from "./dev.js";
import { meRouter } from "./me.js";
import { privacyRouter } from "./privacy.js";
import { profileRouter } from "./profile.js";
import { transactionsRouter } from "./transactions.js";

export function buildApiRouter(store: Store, providers: ProviderRegistry = makeProviderRegistry(store)): Router {
  const router = Router();
  const requireAuth = makeRequireAuth(store);

  router.get("/health", (_req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  router.use("/auth", authRouter(store));
  router.use("/me", meRouter(store, requireAuth));
  router.use("/financial-profile", profileRouter(store, requireAuth));
  router.use("/dashboard", dashboardRouter(store, requireAuth));
  router.use("/transactions", transactionsRouter(store, requireAuth));
  router.use("/decisions", decisionsRouter(store, requireAuth));
  router.use("/chat", chatRouter(store, requireAuth));
  router.use("/privacy", privacyRouter(store, requireAuth));
  router.use("/plan", planRouter(store, requireAuth));
  router.use("/imports", importsRouter(store, providers, requireAuth));
  router.use("/data-consents", dataConsentsRouter(store, providers, requireAuth));
  router.use("/legal", legalRouter(store, requireAuth));

  if (!config.isProduction) {
    router.use("/dev", devRouter(store));
  }

  return router;
}
