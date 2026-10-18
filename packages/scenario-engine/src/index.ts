import type { DecisionResult, FinancialSnapshot, ScenarioType } from "@afi/shared-types";
import { PARAM_SCHEMAS } from "@afi/validation";
import type { ZodTypeAny } from "zod";
import { createContext, type BuildOptions } from "./context.js";
import {
  affordability,
  buyNowVsWait,
  cashVsLoan,
  expenseChange,
  goalContribution,
} from "./scenarios.js";

export * from "./context.js";
export * from "./scenarios.js";

export interface RunScenarioInput {
  snapshot: FinancialSnapshot;
  type: ScenarioType;
  params: unknown;
  question?: string;
  options: BuildOptions;
}

/**
 * Validates params, builds a deterministic context and dispatches to the
 * matching scenario builder. Throws when params fail validation, so the API
 * can surface a precise error instead of a fabricated result.
 */
export function runScenario(input: RunScenarioInput): DecisionResult {
  const schema = PARAM_SCHEMAS[input.type] as unknown as ZodTypeAny;
  const parsed = schema.parse(input.params);
  const ctx = createContext(input.snapshot, input.options);

  switch (input.type) {
    case "affordability":
      return affordability(ctx, parsed);
    case "cash_vs_loan":
      return cashVsLoan(ctx, parsed);
    case "buy_now_vs_wait":
      return buyNowVsWait(ctx, parsed);
    case "goal_contribution":
      return goalContribution(ctx, parsed);
    case "expense_change":
      return expenseChange(ctx, parsed);
  }
}
