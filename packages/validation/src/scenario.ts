import { z } from "zod";
import { monthsField, nonNegativePaise, positivePaise, ratePct } from "./primitives.js";

export const affordabilityParams = z.object({
  purchaseLabel: z.string().trim().min(1).max(80).default("this purchase"),
  purchasePrice: positivePaise,
});

export const cashVsLoanParams = z.object({
  purchaseLabel: z.string().trim().min(1).max(80).default("this purchase"),
  price: positivePaise,
  downPayment: nonNegativePaise,
  annualRatePct: ratePct,
  tenureMonths: monthsField,
  fees: nonNegativePaise.default(0),
});

export const buyNowVsWaitParams = z.object({
  purchaseLabel: z.string().trim().min(1).max(80).default("this purchase"),
  price: positivePaise,
  waitMonths: z.number().int().min(1).max(120),
  assumedReturnPct: ratePct.default(0),
});

export const goalContributionParams = z
  .object({
    goalId: z.string().optional(),
    title: z.string().trim().min(1).max(80).optional(),
    targetAmount: positivePaise.optional(),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
    assumedReturnPct: ratePct.default(0),
  })
  .refine((v) => Boolean(v.goalId) || (v.targetAmount != null && v.targetDate != null), {
    message: "Provide a goalId or both targetAmount and targetDate",
  });

export const expenseChangeParams = z.object({
  label: z.string().trim().min(1).max(80).default("this change"),
  currentMonthly: nonNegativePaise,
  newMonthly: nonNegativePaise,
  durationMonths: monthsField.default(12),
});

export const scenarioReadySchema = z.object({
  question: z.string().trim().max(300).optional(),
});

export const PARAM_SCHEMAS = {
  affordability: affordabilityParams,
  cash_vs_loan: cashVsLoanParams,
  buy_now_vs_wait: buyNowVsWaitParams,
  goal_contribution: goalContributionParams,
  expense_change: expenseChangeParams,
} as const;

export type ScenarioParamsMap = {
  affordability: z.infer<typeof affordabilityParams>;
  cash_vs_loan: z.infer<typeof cashVsLoanParams>;
  buy_now_vs_wait: z.infer<typeof buyNowVsWaitParams>;
  goal_contribution: z.infer<typeof goalContributionParams>;
  expense_change: z.infer<typeof expenseChangeParams>;
};

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty").max(500),
});
