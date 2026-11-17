import type { PlanInput, PlanSimulationResponse, TransactionTag } from "@afi/shared-types";
import { assertPaise } from "./money.js";
import { computeDailyPlan } from "./plan.js";

/**
 * On-demand "Can I afford this today?" against the same engine and data.
 * The hypothetical spend is added as an everyday debit (or an exception if
 * tagged) dated today; nothing is stored.
 */
export function simulateSpend(
  input: PlanInput,
  spend: { amountMinor: number; tag?: TransactionTag | null; category?: string },
): PlanSimulationResponse {
  assertPaise(spend.amountMinor, "amountMinor");
  if (spend.amountMinor <= 0) throw new RangeError("amountMinor must be positive");
  const before = computeDailyPlan(input);
  const after = computeDailyPlan({
    ...input,
    transactions: [
      ...input.transactions,
      {
        id: "__simulated__",
        occurredAt: before.date,
        amountMinor: spend.amountMinor,
        direction: "debit",
        description: "Simulated purchase",
        category: spend.category ?? "Simulated",
        tag: spend.tag ?? null,
      },
    ],
  });
  return {
    amountMinor: spend.amountMinor,
    before,
    after,
    affordableToday: after.leftTodayMinor >= 0 && after.dailyLimitMinor >= before.dailyLimitMinor,
    affordableThisPeriod: after.remainingPoolMinor >= 0,
  };
}
