import { describe, expect, it } from "vitest";
import type { FinancialSnapshot } from "@afi/shared-types";
import { runScenario } from "../src/index.js";

const R = 100;
const NOW = new Date("2026-10-15T00:00:00.000Z");

function snapshot(overrides: Partial<FinancialSnapshot> = {}): FinancialSnapshot {
  return {
    id: "snap_1",
    userId: "u1",
    createdAt: NOW.toISOString(),
    dataVersion: 3,
    currency: "INR",
    income: [
      { id: "i1", userId: "u1", label: "Salary", type: "salary", amount: 80_000 * R, frequency: "monthly", variability: "fixed", asOf: "2026-10-01" },
    ],
    expenses: [
      { id: "e1", userId: "u1", label: "Rent", category: "housing", amount: 25_000 * R, frequency: "monthly", essential: true, asOf: "2026-10-01" },
      { id: "e2", userId: "u1", label: "Groceries", category: "food", amount: 15_000 * R, frequency: "monthly", essential: true, asOf: "2026-10-01" },
    ],
    accounts: [
      { id: "a1", userId: "u1", type: "savings", label: "Bank", balance: 500_000 * R, source: "manual", asOf: "2026-10-01" },
    ],
    transactions: [],
    assets: [],
    liabilities: [],
    investments: [],
    insurance: [],
    goals: [
      { id: "g1", userId: "u1", title: "Emergency fund", targetAmount: 600_000 * R, targetDate: "2027-10-15", priority: "high", currentSaved: 0 },
    ],
    ...overrides,
  };
}

function opts() {
  return { decisionId: "dec_1", now: NOW };
}

describe("affordability", () => {
  it("reports the cash remaining", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "affordability",
      params: { purchasePrice: 300_000 * R, purchaseLabel: "a bike" },
      options: opts(),
    });
    expect(result.type).toBe("affordability");
    const cash = result.scenarios[0]!.metrics.cashAfterPurchase!;
    expect(cash.value).toBe(200_000 * R);
    expect(cash.formulaId).toBe("FE-AFFORDABILITY-1");
  });

  it("warns critically when funds are short", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "affordability",
      params: { purchasePrice: 900_000 * R, purchaseLabel: "a car" },
      options: opts(),
    });
    expect(result.warnings.some((w) => w.severity === "critical")).toBe(true);
  });
});

describe("cash vs loan", () => {
  it("produces two comparable scenarios with a tested EMI", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "cash_vs_loan",
      params: {
        purchaseLabel: "a car",
        price: 1_000_000 * R,
        downPayment: 200_000 * R,
        annualRatePct: 12,
        tenureMonths: 12,
        fees: 5_000 * R,
      },
      options: opts(),
    });
    expect(result.scenarios).toHaveLength(2);
    const loan = result.scenarios[1]!;
    // principal = Rs 8,00,000 at 12% for 12 months
    expect(loan.metrics.emi!.value).toBeGreaterThan(0);
    expect(loan.metrics.totalInterest!.value).toBeGreaterThan(0);
    expect(loan.metrics.totalCost!.value).toBeGreaterThan(1_000_000 * R);
  });
});

describe("buy now vs wait", () => {
  it("projects savings over the wait period", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "buy_now_vs_wait",
      params: { purchaseLabel: "a laptop", price: 100_000 * R, waitMonths: 6, assumedReturnPct: 0 },
      options: opts(),
    });
    const wait = result.scenarios.find((s) => s.id === "wait")!;
    // surplus = 80000 - 40000 = 40000/month -> 6 months = 240000 added
    expect(wait.metrics.projectedSavings!.value).toBe((500_000 + 40_000 * 6) * R);
  });
});

describe("goal contribution", () => {
  it("uses the goal from the snapshot", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "goal_contribution",
      params: { goalId: "g1" },
      options: opts(),
    });
    const required = result.scenarios[0]!.metrics.requiredMonthly!;
    // 12 months to save Rs 6,00,000 => Rs 50,000/month
    expect(required.value).toBe(50_000 * R);
  });
});

describe("expense change", () => {
  it("computes the monthly delta and new surplus", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "expense_change",
      params: { label: "a new subscription", currentMonthly: 0, newMonthly: 2_000 * R, durationMonths: 12 },
      options: opts(),
    });
    const m = result.scenarios[0]!.metrics;
    expect(m.monthlyDelta!.value).toBe(2_000 * R);
    expect(m.newSurplus!.value).toBe(38_000 * R);
  });

  it("warns critically when the change causes negative cash flow", () => {
    const result = runScenario({
      snapshot: snapshot(),
      type: "expense_change",
      params: { label: "a big EMI", currentMonthly: 0, newMonthly: 50_000 * R, durationMonths: 12 },
      options: opts(),
    });
    expect(result.warnings.some((w) => w.severity === "critical")).toBe(true);
  });
});

describe("validation", () => {
  it("rejects invalid params instead of fabricating a result", () => {
    expect(() =>
      runScenario({
        snapshot: snapshot(),
        type: "affordability",
        params: { purchasePrice: -5 },
        options: opts(),
      }),
    ).toThrow();
  });
});
