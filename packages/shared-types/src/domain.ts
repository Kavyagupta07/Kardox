import type { Paise } from "./money.js";

export type CurrencyCode = "INR";

export type Frequency = "daily" | "weekly" | "monthly" | "annual" | "one_time";

export type Variability = "fixed" | "variable" | "irregular";

export type ProfileType =
  | "student"
  | "salaried"
  | "freelancer"
  | "homemaker"
  | "business_owner"
  | "other";

export type Tone = "neutral" | "direct" | "playful";

export type DataQuality = "high" | "medium" | "low" | "unknown";

export type Liquidity = "liquid" | "semi_liquid" | "illiquid";

export type LiabilityType =
  | "home_loan"
  | "car_loan"
  | "personal_loan"
  | "education_loan"
  | "credit_card"
  | "other";

export interface User {
  id: string;
  email: string;
  verifiedAt: string | null;
  createdAt: string;
  status: "active" | "disabled";
}

export interface UserPreferences {
  userId: string;
  displayName: string;
  profileType: ProfileType;
  language: "en" | "hi" | "hinglish";
  currency: CurrencyCode;
  tone: Tone;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  purpose: string;
  noticeVersion: string;
  grantedAt: string;
  revokedAt: string | null;
}

export interface IncomeSource {
  id: string;
  userId: string;
  label: string;
  type: "salary" | "freelance" | "business" | "rental" | "interest" | "other";
  amount: Paise;
  frequency: Frequency;
  variability: Variability;
  asOf: string;
}

export interface ExpenseItem {
  id: string;
  userId: string;
  label: string;
  category: string;
  amount: Paise;
  frequency: Frequency;
  essential: boolean;
  asOf: string;
}

export interface Account {
  id: string;
  userId: string;
  type: "savings" | "current" | "cash" | "wallet";
  label: string;
  balance: Paise;
  source: "manual" | "import";
  asOf: string;
}

export type TransactionDirection = "credit" | "debit";

/**
 * Exception tags mark one-off spending that should not silently erode the
 * daily plan. See docs/financial-models/daily-plan.md, rule PE-EXC-1.
 */
export type TransactionTag = "emergency" | "trip" | "medical" | "social" | "other";

export const TRANSACTION_TAGS: readonly TransactionTag[] = ["emergency", "trip", "medical", "social", "other"];

/** Where a normalized record came from. "aa" is reserved for a future Account Aggregator adapter. */
export type TransactionSource = "manual" | "csv" | "aa" | "seed";

/**
 * The single normalized transaction shape (brief section 3). Every source
 * (manual quick-add, CSV import, a future AA adapter) produces exactly this.
 * The plan engine never sees `source`; provenance is for tracing and deletion.
 */
export interface Transaction {
  id: string;
  userId: string;
  accountId: string | null;
  /** Calendar date of the transaction, YYYY-MM-DD. */
  occurredAt: string;
  /** Always a positive integer number of paise. Sign lives in `direction`. */
  amountMinor: Paise;
  currency: CurrencyCode;
  direction: TransactionDirection;
  description: string;
  category: string;
  tag: TransactionTag | null;
  source: TransactionSource;
  /** Source-specific reference: client idempotency key, CSV file name + row, provider txn id. */
  sourceRef: string | null;
  importBatchId: string | null;
  /** Hash of stable fields; unique per user. Prevents duplicate ingestion. */
  dedupeKey: string;
  /** Pointer into the restricted source payload store, if any. */
  sourcePayloadRef: string | null;
  reviewStatus: "confirmed" | "needs_review" | "corrected";
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Asset {
  id: string;
  userId: string;
  type: "cash" | "deposit" | "property" | "vehicle" | "gold" | "other";
  label: string;
  estimatedValue: Paise;
  valuationDate: string;
  liquidity: Liquidity;
}

export interface Liability {
  id: string;
  userId: string;
  type: LiabilityType;
  label: string;
  balance: Paise;
  annualRatePct: number;
  emi: Paise | null;
  remainingMonths: number | null;
}

export interface Investment {
  id: string;
  userId: string;
  instrument: string;
  assetClass: "equity" | "debt" | "gold" | "real_estate" | "cash_equivalent" | "other";
  investedValue: Paise;
  currentValue: Paise;
  valuationDate: string;
}

export interface InsurancePolicy {
  id: string;
  userId: string;
  type: "term_life" | "health" | "vehicle" | "other";
  premium: Paise;
  frequency: Frequency;
  sumInsured: Paise | null;
  renewalDate: string | null;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  targetAmount: Paise;
  targetDate: string;
  priority: "high" | "medium" | "low";
  currentSaved: Paise;
}

export interface FinancialProfile {
  userId: string;
  completeness: number;
  lastCalculatedAt: string | null;
  dataVersion: number;
}

/**
 * A point-in-time, user-scoped view of financial state used by the engines.
 * It is deliberately a plain data object so it can be persisted, versioned
 * and passed to pure functions.
 */
export interface FinancialSnapshot {
  id: string;
  userId: string;
  createdAt: string;
  dataVersion: number;
  currency: CurrencyCode;
  income: IncomeSource[];
  expenses: ExpenseItem[];
  accounts: Account[];
  transactions: Transaction[];
  assets: Asset[];
  liabilities: Liability[];
  investments: Investment[];
  insurance: InsurancePolicy[];
  goals: Goal[];
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
  requestId: string;
  result: "ok" | "denied" | "error";
}
