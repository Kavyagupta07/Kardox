import type { FinancialSnapshot } from "@afi/shared-types";

export interface CompletenessResult {
  /** 0..1 weighted completeness across relevance-weighted sections. */
  completeness: number;
  present: string[];
  missing: string[];
}

const WEIGHTS: Array<{ key: string; weight: number; has: (s: FinancialSnapshot) => boolean }> = [
  { key: "income", weight: 3, has: (s) => s.income.length > 0 },
  { key: "expenses", weight: 3, has: (s) => s.expenses.length > 0 },
  { key: "accounts", weight: 2, has: (s) => s.accounts.length > 0 },
  { key: "assets", weight: 1.5, has: (s) => s.assets.length > 0 },
  { key: "liabilities", weight: 1.5, has: (s) => s.liabilities.length > 0 },
  { key: "investments", weight: 1, has: (s) => s.investments.length > 0 },
  { key: "insurance", weight: 1, has: (s) => s.insurance.length > 0 },
  { key: "goals", weight: 2, has: (s) => s.goals.length > 0 },
];

export function computeCompleteness(snapshot: FinancialSnapshot): CompletenessResult {
  const totalWeight = WEIGHTS.reduce((s, w) => s + w.weight, 0);
  let earned = 0;
  const present: string[] = [];
  const missing: string[] = [];

  for (const w of WEIGHTS) {
    if (w.has(snapshot)) {
      earned += w.weight;
      present.push(w.key);
    } else {
      missing.push(w.key);
    }
  }

  return {
    completeness: Math.round((earned / totalWeight) * 100) / 100,
    present,
    missing,
  };
}
