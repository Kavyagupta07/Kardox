import { z } from "zod";
import {
  currency,
  frequency,
  isoDate,
  monthsField,
  nonNegativePaise,
  positivePaise,
  ratePct,
  variability,
} from "./primitives.js";

/**
 * Profile items are replaced wholesale on update. A client may echo back an
 * item's existing id to keep it stable (decisions reference goal ids); the
 * server only honours ids it already issued and assigns new ones otherwise.
 */
const profileItemId = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/).optional();

export const incomeSourceSchema = z.object({
  id: profileItemId,
  label: z.string().trim().min(1).max(80),
  type: z.enum(["salary", "freelance", "business", "rental", "interest", "other"]),
  amount: positivePaise,
  frequency,
  variability,
  asOf: isoDate,
});

export const expenseItemSchema = z.object({
  id: profileItemId,
  label: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(60),
  amount: positivePaise,
  frequency,
  essential: z.boolean(),
  asOf: isoDate,
});

export const accountSchema = z.object({
  id: profileItemId,
  type: z.enum(["savings", "current", "cash", "wallet"]),
  label: z.string().trim().min(1).max(80),
  balance: nonNegativePaise,
  asOf: isoDate,
});

export const transactionTag = z.enum(["emergency", "trip", "medical", "social", "other"]);

/**
 * Manual quick-add (brief DATA-2). The client never sets provenance; the
 * ingestion layer adds source, dedupeKey and timestamps.
 */
export const transactionSchema = z.object({
  occurredAt: isoDate,
  amountMinor: positivePaise,
  currency: currency.default("INR"),
  direction: z.enum(["credit", "debit"]),
  description: z.string().trim().min(1).max(140),
  category: z.string().trim().min(1).max(60),
  tag: transactionTag.nullable().default(null),
  /** Client-generated idempotency key so a retried quick-add is not stored twice. */
  clientRef: z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/).optional(),
});

export type TransactionInput = z.infer<typeof transactionSchema>;

export const assetSchema = z.object({
  id: profileItemId,
  type: z.enum(["cash", "deposit", "property", "vehicle", "gold", "other"]),
  label: z.string().trim().min(1).max(80),
  estimatedValue: nonNegativePaise,
  valuationDate: isoDate,
  liquidity: z.enum(["liquid", "semi_liquid", "illiquid"]),
});

export const liabilitySchema = z.object({
  id: profileItemId,
  type: z.enum(["home_loan", "car_loan", "personal_loan", "education_loan", "credit_card", "other"]),
  label: z.string().trim().min(1).max(80),
  balance: positivePaise,
  annualRatePct: ratePct,
  emi: nonNegativePaise.nullable().default(null),
  remainingMonths: monthsField.nullable().default(null),
});

export const investmentSchema = z.object({
  id: profileItemId,
  instrument: z.string().trim().min(1).max(80),
  assetClass: z.enum(["equity", "debt", "gold", "real_estate", "cash_equivalent", "other"]),
  investedValue: nonNegativePaise,
  currentValue: nonNegativePaise,
  valuationDate: isoDate,
});

export const insurancePolicySchema = z.object({
  id: profileItemId,
  type: z.enum(["term_life", "health", "vehicle", "other"]),
  premium: positivePaise,
  frequency,
  sumInsured: nonNegativePaise.nullable().default(null),
  renewalDate: isoDate.nullable().default(null),
});

export const goalSchema = z.object({
  id: profileItemId,
  title: z.string().trim().min(1).max(80),
  targetAmount: positivePaise,
  targetDate: isoDate,
  priority: z.enum(["high", "medium", "low"]),
  currentSaved: nonNegativePaise.default(0),
});

/**
 * A partial profile update. Sections are replaced wholesale when provided,
 * which keeps the client simple and the server deterministic.
 */
export const profileUpdateSchema = z.object({
  income: z.array(incomeSourceSchema).optional(),
  expenses: z.array(expenseItemSchema).optional(),
  accounts: z.array(accountSchema).optional(),
  assets: z.array(assetSchema).optional(),
  liabilities: z.array(liabilitySchema).optional(),
  investments: z.array(investmentSchema).optional(),
  insurance: z.array(insurancePolicySchema).optional(),
  goals: z.array(goalSchema).optional(),
  completeOnboarding: z.boolean().optional(),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
