import type {
  Account,
  Asset,
  ExpenseItem,
  Goal,
  IncomeSource,
  InsurancePolicy,
  Investment,
  Liability,
  Transaction,
  UserPreferences,
} from "@afi/shared-types";
import { computeCompleteness } from "@afi/financial-engine";
import { hashPassword } from "../lib/crypto.js";
import { newId } from "../lib/ids.js";
import { PRIVACY_NOTICE, TERMS } from "../legal/documents.js";
import { emptyProfile } from "../store/db.js";
import { ingestTransactions } from "./ingestion.js";
import type { Store } from "../store/store.js";

export const DEMO_EMAIL = "demo@kardox.app";
export const DEMO_PASSWORD = "demo12345";

const R = 100;
const r = (rupees: number) => Math.round(rupees * R);

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function monthsFromNow(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function ensureDemoUser(
  store: Store,
): Promise<{ userId: string; created: boolean }> {
  const existing = store.read().users.find((u) => u.email === DEMO_EMAIL);
  if (existing) return { userId: existing.id, created: false };

  const userId = newId("user");
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = new Date().toISOString();

  const income: IncomeSource[] = [
    { id: newId("inc"), userId, label: "Salary", type: "salary", amount: r(85_000), frequency: "monthly", variability: "fixed", asOf: today() },
    { id: newId("inc"), userId, label: "Freelance design", type: "freelance", amount: r(96_000), frequency: "annual", variability: "variable", asOf: today() },
  ];

  const expenses: ExpenseItem[] = [
    { id: newId("exp"), userId, label: "Rent", category: "Housing", amount: r(22_000), frequency: "monthly", essential: true, asOf: today() },
    { id: newId("exp"), userId, label: "Groceries", category: "Food", amount: r(9_000), frequency: "monthly", essential: true, asOf: today() },
    { id: newId("exp"), userId, label: "Transport & fuel", category: "Transport", amount: r(4_500), frequency: "monthly", essential: true, asOf: today() },
    { id: newId("exp"), userId, label: "Electricity & internet", category: "Utilities", amount: r(3_200), frequency: "monthly", essential: true, asOf: today() },
    { id: newId("exp"), userId, label: "Dining out", category: "Lifestyle", amount: r(6_000), frequency: "monthly", essential: false, asOf: today() },
    { id: newId("exp"), userId, label: "Streaming subscriptions", category: "Subscriptions", amount: r(1_500), frequency: "monthly", essential: false, asOf: today() },
    { id: newId("exp"), userId, label: "Upskilling course", category: "Education", amount: r(60_000), frequency: "annual", essential: false, asOf: today() },
    { id: newId("exp"), userId, label: "Gym & health", category: "Health", amount: r(2_000), frequency: "monthly", essential: true, asOf: today() },
  ];

  const accounts: Account[] = [
    { id: newId("acc"), userId, type: "savings", label: "Salary account", balance: r(180_000), source: "manual", asOf: today() },
    { id: newId("acc"), userId, type: "current", label: "Secondary account", balance: r(45_000), source: "manual", asOf: today() },
    { id: newId("acc"), userId, type: "cash", label: "Cash in hand", balance: r(6_000), source: "manual", asOf: today() },
  ];

  const assets: Asset[] = [
    { id: newId("ast"), userId, type: "deposit", label: "Fixed deposit", estimatedValue: r(150_000), valuationDate: today(), liquidity: "semi_liquid" },
    { id: newId("ast"), userId, type: "vehicle", label: "Motorbike", estimatedValue: r(70_000), valuationDate: today(), liquidity: "illiquid" },
    { id: newId("ast"), userId, type: "gold", label: "Gold jewellery", estimatedValue: r(90_000), valuationDate: today(), liquidity: "semi_liquid" },
  ];

  const liabilities: Liability[] = [
    { id: newId("lia"), userId, type: "personal_loan", label: "Personal loan", balance: r(120_000), annualRatePct: 13.5, emi: r(6_200), remainingMonths: 22 },
    { id: newId("lia"), userId, type: "credit_card", label: "Credit card outstanding", balance: r(18_000), annualRatePct: 36, emi: null, remainingMonths: null },
  ];

  const investments: Investment[] = [
    { id: newId("inv"), userId, instrument: "Index mutual fund", assetClass: "equity", investedValue: r(220_000), currentValue: r(265_000), valuationDate: today() },
    { id: newId("inv"), userId, instrument: "Public provident fund", assetClass: "debt", investedValue: r(90_000), currentValue: r(96_000), valuationDate: today() },
  ];

  const insurance: InsurancePolicy[] = [
    { id: newId("ins"), userId, type: "term_life", premium: r(12_000), frequency: "annual", sumInsured: r(10_000_000), renewalDate: monthsFromNow(5) },
    { id: newId("ins"), userId, type: "health", premium: r(18_000), frequency: "annual", sumInsured: r(500_000), renewalDate: monthsFromNow(8) },
  ];

  const goals: Goal[] = [
    { id: newId("goal"), userId, title: "Emergency fund", targetAmount: r(300_000), targetDate: monthsFromNow(9), priority: "high", currentSaved: r(180_000) },
    { id: newId("goal"), userId, title: "Japan trip", targetAmount: r(200_000), targetDate: monthsFromNow(14), priority: "medium", currentSaved: r(40_000) },
    { id: newId("goal"), userId, title: "New laptop", targetAmount: r(90_000), targetDate: monthsFromNow(3), priority: "medium", currentSaved: r(15_000) },
  ];

  const transactionSeed: Array<[string, number, string, number, "credit" | "debit"]> = [
    ["Swiggy order", 0, "Lifestyle", 640, "debit"],
    ["Metro card recharge", 1, "Transport", 500, "debit"],
    ["Salary credited", 2, "Income", 85_000, "credit"],
    ["Electricity bill", 3, "Utilities", 1_840, "debit"],
    ["BigBasket groceries", 4, "Food", 3_250, "debit"],
    ["Netflix subscription", 5, "Subscriptions", 649, "debit"],
    ["Petrol", 6, "Transport", 2_100, "debit"],
    ["Cult.fit membership", 7, "Health", 2_000, "debit"],
    ["Amazon order", 8, "Lifestyle", 1_299, "debit"],
    ["Rent paid", 9, "Housing", 22_000, "debit"],
    ["Zomato order", 10, "Lifestyle", 480, "debit"],
    ["Udemy course", 12, "Education", 1_199, "debit"],
  ];
  const seedRecords = transactionSeed.map(([description, ago, category, rupees, direction], i) => ({
    occurredAt: daysAgo(ago),
    amountMinor: r(rupees),
    direction,
    description,
    category,
    tag: null,
    sourceRef: `seed-${i}`,
    occurrence: 0,
  }));
  const transactions: Transaction[] = [];

  const preferences: UserPreferences = {
    userId,
    displayName: "Demo User",
    profileType: "salaried",
    language: "en",
    currency: "INR",
    tone: "neutral",
  };

  store.update((db) => {
    db.users.push({ id: userId, email: DEMO_EMAIL, verifiedAt: now, createdAt: now, status: "active" });
    db.credentials.push({ userId, passwordHash });
    db.preferences.push(preferences);
    db.consents.push({
      id: newId("consent"),
      userId,
      purpose: "core_financial_intelligence",
      noticeVersion: "2026-10-15",
      grantedAt: now,
      revokedAt: null,
    });

    const profile = emptyProfile();
    Object.assign(profile, {
      income,
      expenses,
      accounts,
      assets,
      liabilities,
      investments,
      insurance,
      goals,
      dataVersion: 1,
      onboardedAt: now,
      lastCalculatedAt: now,
    });
    profile.completeness = computeCompleteness({
      id: "seed",
      userId,
      createdAt: now,
      dataVersion: 1,
      currency: "INR",
      income,
      expenses,
      accounts,
      assets,
      liabilities,
      investments,
      insurance,
      goals,
      transactions,
    }).completeness;

    db.profiles[userId] = profile;
    db.planSettings[userId] = { savingsTargetMinor: r(15_000) };
    db.legalAcceptances.push(
      { id: newId("legal"), userId, document: "terms", version: TERMS.version, acceptedAt: now },
      { id: newId("legal"), userId, document: "privacy_notice", version: PRIVACY_NOTICE.version, acceptedAt: now },
    );
  });
  // Seed data goes through the same ingestion path as every other source.
  ingestTransactions(store, userId, seedRecords, { source: "seed" });

  return { userId, created: true };
}
