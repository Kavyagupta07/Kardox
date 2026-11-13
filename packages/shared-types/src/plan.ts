import type { Paise } from "./money.js";
import type { TransactionDirection, TransactionTag } from "./domain.js";

/** Formula identifiers for the daily plan engine. See docs/financial-models/daily-plan.md. */
export type PlanFormulaId = "PE-DAILY-1";

export const PLAN_ENGINE_VERSION = "1.0.0";

export interface PlanCommitment {
  label: string;
  /** Category used to match debits that pay this commitment (rule PE-COMMIT-1). */
  category: string;
  /** Monthly amount, paise. */
  amountMinor: Paise;
}

/** The minimum a transaction must carry for the engine. Source is deliberately absent. */
export interface PlanTransaction {
  id: string;
  occurredAt: string;
  amountMinor: Paise;
  direction: TransactionDirection;
  description: string;
  category: string;
  tag: TransactionTag | null;
}

export interface PlanInput {
  /** Today's date, YYYY-MM-DD. Passed in: the engine never reads a clock. */
  today: string;
  /** Planned monthly income, paise. */
  plannedIncomeMinor: Paise;
  commitments: PlanCommitment[];
  /** Monthly savings target, paise. */
  savingsTargetMinor: Paise;
  /** Any transactions; the engine selects the ones inside the current period. */
  transactions: PlanTransaction[];
}

export type PlanStatus = "on_track" | "tight" | "over";

export interface TraceInput {
  key: string;
  label: string;
  value: Paise | number;
  unit: "paise" | "days" | "count";
  source: string;
}

export interface TraceStep {
  key: string;
  label: string;
  expression: string;
  value: Paise | number;
  unit: "paise" | "days";
}

export interface TraceRule {
  id: string;
  description: string;
  effectMinor: Paise;
}

export interface PlanTrace {
  formulaId: PlanFormulaId;
  engineVersion: string;
  formula: string;
  rounding: string;
  inputs: TraceInput[];
  steps: TraceStep[];
  rulesApplied: TraceRule[];
  assumptions: string[];
  /** Transaction ids that contributed to `spentBeforeToday`, `spentToday` or exceptions. */
  evidence: { transactionId: string; bucket: "spend" | "commitment" | "savings" | "exception" | "income" | "ignored"; countedMinor: Paise }[];
}

export interface DailyPlan {
  date: string;
  periodStart: string;
  periodEnd: string;
  /** Days left in the period including today. */
  daysRemaining: number;
  /** The limit for today, fixed at the start of the day. Paise, rounded down to whole rupees. */
  dailyLimitMinor: Paise;
  spentTodayMinor: Paise;
  /** dailyLimit - spentToday. Negative means today is over the limit. */
  leftTodayMinor: Paise;
  /** What remains for the rest of the period after commitments, savings and spending so far. */
  remainingPoolMinor: Paise;
  /** Projected limit for tomorrow if nothing more is spent today. Null on the last day of the period. */
  tomorrowLimitMinor: Paise | null;
  status: PlanStatus;
  incomeMinor: Paise;
  commitmentsMinor: Paise;
  savingsMinor: Paise;
  spentBeforeTodayMinor: Paise;
  exceptionsMinor: Paise;
  trace: PlanTrace;
}

export interface PlanChangeReason {
  key: string;
  text: string;
  /** Effect of this input's change on today's daily limit, paise (may be approximate when several inputs move). */
  effectOnLimitMinor: Paise;
}

export interface PlanChange {
  fromDate: string;
  fromLimitMinor: Paise;
  toLimitMinor: Paise;
  deltaMinor: Paise;
  reasons: PlanChangeReason[];
}

export interface PlanSettings {
  savingsTargetMinor: Paise;
}

export interface PlanTodayResponse {
  plan: DailyPlan;
  change: PlanChange | null;
  settings: PlanSettings;
  /** Explicit about what the plan is based on, so the UI never overstates it. */
  basis: { hasIncome: boolean; commitmentCount: number; transactionCount: number };
}

export interface PlanSimulationResponse {
  amountMinor: Paise;
  before: DailyPlan;
  after: DailyPlan;
  /** True when the spend fits inside what is left today. */
  affordableToday: boolean;
  /** True when the spend fits inside the remaining pool for the period. */
  affordableThisPeriod: boolean;
}
