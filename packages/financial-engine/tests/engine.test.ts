import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { FinancialSnapshot } from "@afi/shared-types";
import {
  amortization,
  availableCashFlow,
  computeCompleteness,
  computeSummary,
  emi,
  emergencyBufferMonths,
  futureValue,
  loanCost,
  monthlyDebtPayments,
  monthlyExpenses,
  monthlyIncome,
  monthsToAfford,
  netWorth,
  requiredMonthlyContribution,
  savingsRatePct,
  toMonthly,
} from "../src/index.js";

const R = 100; // 1 rupee in paise

let seq = 0;
function id(prefix: string): string {
  seq += 1;
  return `${prefix}_${seq}`;
}

function emptySnapshot(overrides: Partial<FinancialSnapshot> = {}): FinancialSnapshot {
  return {
    id: "snap",
    userId: "u1",
    createdAt: "2026-10-15T00:00:00.000Z",
    dataVersion: 1,
    currency: "INR",
    income: [],
    expenses: [],
    accounts: [],
    transactions: [],
    assets: [],
    liabilities: [],
    investments: [],
    insurance: [],
    goals: [],
    ...overrides,
  };
}

describe("frequency normalisation", () => {
  it("normalises annual to monthly", () => {
    expect(toMonthly(1_200_000, "annual")).toBe(100_000);
  });
  it("normalises weekly to monthly with 52/12", () => {
    expect(toMonthly(100_000, "weekly")).toBe(433_333);
  });
  it("normalises daily using 30.4375 days", () => {
    expect(toMonthly(1000, "daily")).toBe(30_438);
  });
  it("treats one_time as non-recurring", () => {
    expect(toMonthly(5_000_000, "one_time")).toBe(0);
  });
});

describe("net worth", () => {
  it("subtracts liabilities from assets", () => {
    const r = netWorth([{ estimatedValue: 500_000 }], [{ balance: 200_000 }]);
    expect(r.totalAssets).toBe(500_000);
    expect(r.totalLiabilities).toBe(200_000);
    expect(r.netWorth).toBe(300_000);
  });

  it("property: netWorth === totalAssets - totalLiabilities", () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 1e9 })),
        fc.array(fc.nat({ max: 1e9 })),
        (assets, liabilities) => {
          const r = netWorth(
            assets.map((estimatedValue) => ({ estimatedValue })),
            liabilities.map((balance) => ({ balance })),
          );
          expect(r.netWorth).toBe(r.totalAssets - r.totalLiabilities);
        },
      ),
    );
  });
});

describe("income and expenses", () => {
  it("flags irregular income as an estimate", () => {
    const r = monthlyIncome([
      { id: id("i"), userId: "u", label: "Salary", type: "salary", amount: 60000 * R, frequency: "monthly", variability: "fixed", asOf: "2026-10-01" },
      { id: id("i"), userId: "u", label: "Freelance", type: "freelance", amount: 120000 * R, frequency: "annual", variability: "irregular", asOf: "2026-10-01" },
    ]);
    expect(r.total).toBe(70000 * R);
    expect(r.isEstimate).toBe(true);
  });

  it("computes essential monthly expenses separately", () => {
    const r = monthlyExpenses([
      { id: id("e"), userId: "u", label: "Rent", category: "housing", amount: 25000 * R, frequency: "monthly", essential: true, asOf: "x" },
      { id: id("e"), userId: "u", label: "OTT", category: "subscriptions", amount: 12000 * R, frequency: "annual", essential: false, asOf: "x" },
    ]);
    expect(r.total).toBe(26000 * R);
    expect(r.essentialTotal).toBe(25000 * R);
  });
});

describe("cash flow and ratios", () => {
  it("computes available cash flow", () => {
    expect(availableCashFlow(100_000, 60_000, 10_000)).toBe(30_000);
  });

  it("computes savings rate as a percentage", () => {
    expect(savingsRatePct(100_000, 60_000, 10_000)).toBe(30);
  });

  it("returns null savings rate for zero income (no divide by zero)", () => {
    expect(savingsRatePct(0, 60_000, 0)).toBeNull();
  });

  it("property: savings rate is null exactly when income <= 0", () => {
    fc.assert(
      fc.property(fc.nat({ max: 1e8 }), fc.nat({ max: 1e8 }), fc.nat({ max: 1e8 }), (income, exp, debt) => {
        const r = savingsRatePct(income, exp, debt);
        if (income <= 0) expect(r).toBeNull();
        else expect(typeof r).toBe("number");
      }),
    );
  });

  it("computes emergency buffer in months", () => {
    expect(emergencyBufferMonths(300_000, 100_000)).toBe(3);
    expect(emergencyBufferMonths(300_000, 0)).toBeNull();
  });
});

describe("debt payments", () => {
  it("uses explicit EMI when present and derives it otherwise", () => {
    const total = monthlyDebtPayments([
      { id: "l1", userId: "u", type: "car_loan", label: "Car", balance: 500_000, annualRatePct: 9, emi: 20_000, remainingMonths: 24 },
      { id: "l2", userId: "u", type: "personal_loan", label: "PL", balance: 1_000_000, annualRatePct: 12, emi: null, remainingMonths: 12 },
    ]);
    expect(total).toBe(20_000 + 88_849);
  });
});

describe("EMI and amortisation", () => {
  it("matches an independently known EMI value", () => {
    // Rs 10,000 principal, 12% annual, 12 months -> ~Rs 888.49
    expect(emi(10_000 * R, 12, 12)).toBe(88_849);
  });

  it("handles a zero interest loan", () => {
    expect(emi(1_200_000, 0, 12)).toBe(100_000);
  });

  it("reports total interest", () => {
    const r = loanCost({ principal: 10_000 * R, annualRatePct: 12, months: 12 });
    expect(r.totalPayment).toBe(88_849 * 12);
    expect(r.totalInterest).toBe(88_849 * 12 - 10_000 * R);
  });

  it("throws on invalid tenure", () => {
    expect(() => emi(1000, 10, 0)).toThrow();
  });

  it("amortisation schedule has one row per month and closes to zero", () => {
    const rows = amortization({ principal: 10_000 * R, annualRatePct: 12, months: 12 });
    expect(rows).toHaveLength(12);
    expect(rows.at(-1)?.closingBalance).toBe(0);
    const principalSum = rows.reduce((s, row) => s + row.principalPaid, 0);
    expect(principalSum).toBe(10_000 * R);
  });

  it("property: amortisation principal repayments sum to the principal", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 100_000_000 }),
        fc.integer({ min: 1, max: 360 }),
        fc.integer({ min: 0, max: 3000 }),
        (principal, months, rateBp) => {
          const rows = amortization({ principal, annualRatePct: rateBp / 100, months });
          const principalSum = rows.reduce((s, row) => s + row.principalPaid, 0);
          expect(principalSum).toBe(principal);
          expect(rows.at(-1)?.closingBalance).toBe(0);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("forecasting", () => {
  it("computes months to afford", () => {
    expect(monthsToAfford(1_000_000, 200_000, 40_000)).toBe(20);
  });
  it("returns null months to afford when there is no surplus", () => {
    expect(monthsToAfford(1_000_000, 200_000, 0)).toBeNull();
  });
  it("returns 0 when already affordable", () => {
    expect(monthsToAfford(100_000, 200_000, 0)).toBe(0);
  });
  it("computes a linear required contribution", () => {
    expect(requiredMonthlyContribution(1_200_000, 0, 12)).toBe(100_000);
  });
  it("requires a smaller contribution when a return is assumed", () => {
    const withReturn = requiredMonthlyContribution(1_200_000, 0, 12, 12);
    expect(withReturn).toBeGreaterThan(0);
    expect(withReturn).toBeLessThan(100_000);
  });
  it("future value with zero return equals a linear projection", () => {
    expect(futureValue(100_000, 10_000, 12, 0)).toBe(100_000 + 10_000 * 12);
  });
});

describe("summary and completeness", () => {
  it("computes a coherent summary", () => {
    const s = emptySnapshot({
      income: [{ id: id("i"), userId: "u", label: "Salary", type: "salary", amount: 100_000 * R, frequency: "monthly", variability: "fixed", asOf: "x" }],
      expenses: [{ id: id("e"), userId: "u", label: "Rent", category: "housing", amount: 40_000 * R, frequency: "monthly", essential: true, asOf: "x" }],
      accounts: [{ id: id("a"), userId: "u", type: "savings", label: "Bank", balance: 400_000 * R, source: "manual", asOf: "x" }],
    });
    const summary = computeSummary(s);
    expect(summary.monthlyIncome).toBe(100_000 * R);
    expect(summary.monthlyExpenses).toBe(40_000 * R);
    expect(summary.availableCashFlow).toBe(60_000 * R);
    expect(summary.savingsRatePct).toBe(60);
    expect(summary.netWorth).toBe(400_000 * R);
    expect(summary.emergencyBufferMonths).toBe(10);
  });

  it("reports zero completeness for an empty snapshot", () => {
    expect(computeCompleteness(emptySnapshot()).completeness).toBe(0);
  });

  it("reports full completeness when every section is present", () => {
    const s = emptySnapshot({
      income: [{ id: id("i"), userId: "u", label: "Salary", type: "salary", amount: 1, frequency: "monthly", variability: "fixed", asOf: "x" }],
      expenses: [{ id: id("e"), userId: "u", label: "Rent", category: "housing", amount: 1, frequency: "monthly", essential: true, asOf: "x" }],
      accounts: [{ id: id("a"), userId: "u", type: "savings", label: "Bank", balance: 1, source: "manual", asOf: "x" }],
      assets: [{ id: id("as"), userId: "u", type: "vehicle", label: "Bike", estimatedValue: 1, valuationDate: "x", liquidity: "illiquid" }],
      liabilities: [{ id: id("l"), userId: "u", type: "personal_loan", label: "PL", balance: 1, annualRatePct: 10, emi: 1, remainingMonths: 12 }],
      investments: [{ id: id("iv"), userId: "u", instrument: "MF", assetClass: "equity", investedValue: 1, currentValue: 1, valuationDate: "x" }],
      insurance: [{ id: id("ip"), userId: "u", type: "term_life", premium: 1, frequency: "annual", sumInsured: 1, renewalDate: "x" }],
      goals: [{ id: id("g"), userId: "u", title: "Emergency", targetAmount: 1, targetDate: "2027-01-01", priority: "high", currentSaved: 0 }],
    });
    expect(computeCompleteness(s).completeness).toBe(1);
  });
});
