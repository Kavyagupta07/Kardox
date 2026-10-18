import { Router } from "express";
import type { FinancialTwinResponse, FieldExplanation } from "@afi/shared-types";
import { profileUpdateSchema } from "@afi/validation";
import { asyncHandler } from "../lib/http.js";
import { audit } from "../services/audit.js";
import { applyProfileUpdate, buildSnapshot, getProfile } from "../services/profile.js";
import type { Store } from "../store/store.js";

const FIELD_EXPLANATIONS: Array<Omit<FieldExplanation, "present"> & { key: string }> = [
  {
    key: "income",
    field: "Income",
    why: "Everything downstream — affordability, savings rate and goal plans — is measured against your income.",
    affects: ["Monthly income", "Savings rate", "Goal contributions"],
  },
  {
    key: "expenses",
    field: "Expenses",
    why: "Spending determines how much is actually free each month and which costs are essential.",
    affects: ["Available cash flow", "Emergency buffer"],
  },
  {
    key: "accounts",
    field: "Accounts & cash",
    why: "Liquid balances tell us what you could pay for today without borrowing.",
    affects: ["Cash affordability", "Emergency buffer"],
  },
  {
    key: "assets",
    field: "Assets",
    why: "Non-cash assets complete your net worth picture. Valuations are estimates and dated.",
    affects: ["Net worth"],
  },
  {
    key: "liabilities",
    field: "Liabilities",
    why: "Loan balances, rates and EMIs drive monthly obligations and true affordability.",
    affects: ["Net worth", "Available cash flow", "Loan comparisons"],
  },
  {
    key: "investments",
    field: "Investments",
    why: "Optional. Holdings add to net worth and long-term goal projections.",
    affects: ["Net worth", "Goal projections"],
  },
  {
    key: "insurance",
    field: "Insurance",
    why: "Optional. Premiums and cover add context; we never judge adequacy without detail.",
    affects: ["Context only"],
  },
  {
    key: "goals",
    field: "Goals",
    why: "Goals turn a balance into a plan — how much to save, by when.",
    affects: ["Goal contributions", "Scenario planning"],
  },
];

export function profileRouter(
  store: Store,
  requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const snapshot = buildSnapshot(store, req.userId!);
      const profile = getProfile(store, req.userId!);
      const present = new Set(
        FIELD_EXPLANATIONS.filter((f) => {
          const value = snapshot[f.key as keyof typeof snapshot];
          return Array.isArray(value) && value.length > 0;
        }).map((f) => f.key),
      );

      const response: FinancialTwinResponse = {
        snapshotId: snapshot.id,
        dataVersion: snapshot.dataVersion,
        createdAt: snapshot.createdAt,
        currency: "INR",
        completeness: profile.completeness,
        income: snapshot.income,
        expenses: snapshot.expenses,
        accounts: snapshot.accounts,
        assets: snapshot.assets,
        liabilities: snapshot.liabilities,
        investments: snapshot.investments,
        insurance: snapshot.insurance,
        goals: snapshot.goals,
        fields: FIELD_EXPLANATIONS.map(({ key, ...rest }) => ({ ...rest, present: present.has(key) })),
      };
      res.json(response);
    }),
  );

  router.put(
    "/",
    asyncHandler(async (req, res) => {
      const input = profileUpdateSchema.parse(req.body);
      const profile = applyProfileUpdate(store, req.userId!, input);
      audit(store, {
        actor: req.userId!,
        action: "profile.update",
        target: `v${profile.dataVersion}`,
        requestId: req.requestId,
      });
      res.json({
        dataVersion: profile.dataVersion,
        completeness: profile.completeness,
        lastCalculatedAt: profile.lastCalculatedAt,
        onboarded: profile.onboardedAt != null,
      });
    }),
  );

  return router;
}
