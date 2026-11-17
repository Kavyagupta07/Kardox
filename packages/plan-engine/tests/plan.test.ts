import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { PlanInput, PlanTransaction } from "@afi/shared-types";
import {
  computeDailyPlan,
  daysInMonth,
  explainPlanChange,
  floorDiv,
  formatRupees,
  limitFromComponents,
  monthPeriod,
  roundDownToRupee,
  simulateSpend,
  splitEvenly,
  sumPaise,
} from "../src/index.js";

const R = 100; // paise per rupee

let seq = 0;
function txn(p: Partial<PlanTransaction> & Pick<PlanTransaction, "occurredAt" | "amountMinor">): PlanTransaction {
  seq += 1;
  return {
    id: p.id ?? `t${String(seq).padStart(4, "0")}`,
    direction: "debit",
    description: "item",
    category: "Food",
    tag: null,
    ...p,
  };
}

function base(over: Partial<PlanInput> = {}): PlanInput {
  return {
    today: "2026-11-14", // November has 30 days -> 17 days remaining including today
    plannedIncomeMinor: 50_000 * R,
    commitments: [{ label: "Rent", category: "Housing", amountMinor: 20_000 * R }],
    savingsTargetMinor: 10_000 * R,
    transactions: [],
    ...over,
  };
}

const step = (plan: ReturnType<typeof computeDailyPlan>, key: string) => plan.trace.steps.find((s) => s.key === key)!.value;

describe("calendar", () => {
  it("handles month lengths and leap years", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(monthPeriod("2026-11-14")).toEqual({ start: "2026-11-01", end: "2026-11-30", daysRemaining: 17, daysInPeriod: 30 });
    expect(monthPeriod("2028-02-29").daysRemaining).toBe(1);
  });

  it("rejects invalid dates", () => {
    expect(() => computeDailyPlan(base({ today: "2026-02-30" }))).toThrow(RangeError);
    expect(() => computeDailyPlan(base({ today: "14/11/2026" }))).toThrow(RangeError);
  });
});

describe("integer money helpers (DATA-1)", () => {
  it("splitEvenly always sums exactly and differs by at most one paisa", () => {
    fc.assert(
      fc.property(fc.integer({ min: -10_000_000_000, max: 10_000_000_000 }), fc.integer({ min: 1, max: 400 }), (total, parts) => {
        const shares = splitEvenly(total, parts);
        expect(shares).toHaveLength(parts);
        expect(sumPaise(shares)).toBe(total);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
        expect(shares.every(Number.isInteger)).toBe(true);
      }),
    );
  });

  it("sums are exact where floats are not", () => {
    // 0.1 + 0.2 style drift cannot happen with integer paise.
    expect(sumPaise([10, 20])).toBe(30);
    expect(sumPaise(Array.from({ length: 1000 }, () => 1))).toBe(1000);
  });

  it("rejects fractional paise", () => {
    expect(() => sumPaise([10.5])).toThrow(TypeError);
    expect(() => splitEvenly(10.5, 2)).toThrow(TypeError);
    expect(() => computeDailyPlan(base({ plannedIncomeMinor: 100.25 }))).toThrow(TypeError);
    expect(() => computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-10", amountMinor: 99.9 })] }))).toThrow(TypeError);
  });

  it("rejects non-positive transaction amounts and negative settings", () => {
    expect(() => computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-10", amountMinor: -500 })] }))).toThrow(RangeError);
    expect(() => computeDailyPlan(base({ savingsTargetMinor: -1 }))).toThrow(RangeError);
    expect(() => splitEvenly(100, 0)).toThrow(RangeError);
    expect(() => floorDiv(1, 0)).toThrow(RangeError);
  });

  it("rounds down to rupees, including negatives", () => {
    expect(roundDownToRupee(117_647)).toBe(117_600);
    expect(roundDownToRupee(117_600)).toBe(117_600);
    expect(roundDownToRupee(-150)).toBe(-200);
    expect(floorDiv(-7, 2)).toBe(-4);
  });

  it("formats rupees with Indian grouping", () => {
    expect(formatRupees(0)).toBe("₹0");
    expect(formatRupees(99_900)).toBe("₹999");
    expect(formatRupees(123_456_700)).toBe("₹12,34,567");
    expect(formatRupees(-150_000)).toBe("-₹1,500");
  });
});

describe("computeDailyPlan (ENG-1, ENG-3)", () => {
  it("applies (income - commitments - savings - spent) / days remaining, rounded down", () => {
    const plan = computeDailyPlan(base());
    // pool = 50,000 - 20,000 - 10,000 = 20,000 rupees over 17 days = 1176.47 -> 1176
    expect(plan.daysRemaining).toBe(17);
    expect(step(plan, "pool")).toBe(20_000 * R);
    expect(step(plan, "rawLimit")).toBe(117_647);
    expect(plan.dailyLimitMinor).toBe(1_176 * R);
    expect(plan.leftTodayMinor).toBe(1_176 * R);
    expect(plan.status).toBe("on_track");
    expect(plan.trace.rulesApplied.map((r) => r.id)).toContain("PE-ROUND-1");
    expect(plan.trace.formulaId).toBe("PE-DAILY-1");
  });

  it("is deterministic and independent of transaction order", () => {
    const txns = [
      txn({ occurredAt: "2026-11-02", amountMinor: 1_200 * R }),
      txn({ occurredAt: "2026-11-14", amountMinor: 300 * R }),
      txn({ occurredAt: "2026-11-05", amountMinor: 20_000 * R, category: "Housing" }),
      txn({ occurredAt: "2026-11-01", amountMinor: 50_000 * R, direction: "credit", category: "Income" }),
    ];
    const a = computeDailyPlan(base({ transactions: txns }));
    const b = computeDailyPlan(base({ transactions: [...txns].reverse() }));
    const c = computeDailyPlan(base({ transactions: txns }));
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it("spending before today lowers the limit; spending today only lowers what is left today (PE-DAY-1)", () => {
    const before = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-13", amountMinor: 1_700 * R })] }));
    // (20,000 - 1,700) / 17 = 1076.47 -> 1076
    expect(before.dailyLimitMinor).toBe(1_076 * R);
    expect(before.spentBeforeTodayMinor).toBe(1_700 * R);

    const today = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-14", amountMinor: 1_000 * R })] }));
    expect(today.dailyLimitMinor).toBe(1_176 * R);
    expect(today.spentTodayMinor).toBe(1_000 * R);
    expect(today.leftTodayMinor).toBe(176 * R);
    expect(today.status).toBe("tight");
    // tomorrow: (20,000 - 1,000) / 16 = 1187.5 -> 1187
    expect(today.tomorrowLimitMinor).toBe(1_187 * R);
    expect(today.trace.rulesApplied.map((r) => r.id)).toContain("PE-DAY-1");
  });

  it("debits in a commitment category pay the commitment first; overflow is spending (PE-COMMIT-1)", () => {
    const paid = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-03", amountMinor: 20_000 * R, category: "housing " })] }));
    expect(paid.spentBeforeTodayMinor).toBe(0);
    expect(paid.dailyLimitMinor).toBe(1_176 * R);
    expect(paid.trace.evidence[0]).toMatchObject({ bucket: "commitment", countedMinor: 20_000 * R });

    const over = computeDailyPlan(
      base({
        transactions: [
          txn({ occurredAt: "2026-11-03", amountMinor: 15_000 * R, category: "Housing" }),
          txn({ occurredAt: "2026-11-04", amountMinor: 6_700 * R, category: "Housing" }),
        ],
      }),
    );
    expect(over.spentBeforeTodayMinor).toBe(1_700 * R);
    expect(over.dailyLimitMinor).toBe(1_076 * R);
    expect(over.trace.rulesApplied.find((r) => r.id === "PE-COMMIT-1")!.effectMinor).toBe(20_000 * R);
  });

  it("uses actual credits when they exceed planned income (PE-INC-1)", () => {
    const plan = computeDailyPlan(
      base({ transactions: [txn({ occurredAt: "2026-11-01", amountMinor: 53_400 * R, direction: "credit", category: "Income" })] }),
    );
    expect(plan.incomeMinor).toBe(53_400 * R);
    expect(plan.dailyLimitMinor).toBe(1_376 * R); // 23,400 / 17 = 1376.47
    expect(plan.trace.rulesApplied.map((r) => r.id)).toContain("PE-INC-1");

    const lower = computeDailyPlan(
      base({ transactions: [txn({ occurredAt: "2026-11-01", amountMinor: 10_000 * R, direction: "credit", category: "Income" })] }),
    );
    expect(lower.incomeMinor).toBe(50_000 * R);
  });

  it("savings uses the larger of target and actual (PE-SAV-1)", () => {
    const under = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-02", amountMinor: 4_000 * R, category: "Savings" })] }));
    expect(under.savingsMinor).toBe(10_000 * R);
    expect(under.dailyLimitMinor).toBe(1_176 * R);

    const overSaved = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-02", amountMinor: 11_700 * R, category: "Savings" })] }));
    expect(overSaved.savingsMinor).toBe(11_700 * R);
    expect(overSaved.dailyLimitMinor).toBe(1_076 * R);
    expect(overSaved.trace.rulesApplied.map((r) => r.id)).toContain("PE-SAV-1");
  });

  it("exception spending comes out of unsaved savings first, then the pool (PE-EXC-1)", () => {
    const absorbed = computeDailyPlan(
      base({ transactions: [txn({ occurredAt: "2026-11-10", amountMinor: 6_000 * R, tag: "medical" })] }),
    );
    expect(absorbed.exceptionsMinor).toBe(6_000 * R);
    expect(absorbed.savingsMinor).toBe(4_000 * R);
    expect(absorbed.dailyLimitMinor).toBe(1_176 * R);
    expect(absorbed.spentBeforeTodayMinor).toBe(0);

    const excess = computeDailyPlan(
      base({
        transactions: [
          txn({ occurredAt: "2026-11-02", amountMinor: 3_000 * R, category: "Savings" }),
          txn({ occurredAt: "2026-11-10", amountMinor: 8_700 * R, tag: "emergency" }),
        ],
      }),
    );
    // unsaved target = 7,000 absorbed; 1,700 excess reduces the pool
    expect(excess.savingsMinor).toBe(3_000 * R);
    expect(excess.dailyLimitMinor).toBe(1_076 * R);
    expect(excess.trace.rulesApplied.find((r) => r.id === "PE-EXC-1")!.effectMinor).toBe(7_000 * R);

    // A tagged debit in a commitment category is still an exception, not a commitment payment.
    const taggedRent = computeDailyPlan(
      base({ savingsTargetMinor: 0, transactions: [txn({ occurredAt: "2026-11-10", amountMinor: 1_700 * R, tag: "trip", category: "Housing" })] }),
    );
    expect(taggedRent.exceptionsMinor).toBe(1_700 * R);
  });

  it("ignores transfers, future-dated and previous-month transactions", () => {
    const plan = computeDailyPlan(
      base({
        transactions: [
          txn({ occurredAt: "2026-11-05", amountMinor: 9_999 * R, category: "Transfer" }),
          txn({ occurredAt: "2026-11-05", amountMinor: 9_999 * R, category: "Transfer", direction: "credit" }),
          txn({ occurredAt: "2026-11-20", amountMinor: 9_999 * R }),
          txn({ occurredAt: "2026-10-31", amountMinor: 9_999 * R }),
        ],
      }),
    );
    expect(plan.dailyLimitMinor).toBe(1_176 * R);
    expect(plan.trace.evidence.every((e) => e.bucket === "ignored")).toBe(true);
    expect(plan.trace.inputs.find((i) => i.key === "transactionsCounted")!.value).toBe(2);
  });

  it("never shows a negative limit; overspending is status 'over'", () => {
    const broke = computeDailyPlan(base({ plannedIncomeMinor: 25_000 * R }));
    expect(step(broke, "pool")).toBe(-5_000 * R);
    expect(broke.dailyLimitMinor).toBe(0);
    expect(broke.status).toBe("over");
    expect(broke.tomorrowLimitMinor).toBe(0);

    const overToday = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-14", amountMinor: 1_500 * R })] }));
    expect(overToday.leftTodayMinor).toBe(-324 * R);
    expect(overToday.status).toBe("over");

    const noIncome = computeDailyPlan(base({ plannedIncomeMinor: 0, commitments: [], savingsTargetMinor: 0 }));
    expect(noIncome.dailyLimitMinor).toBe(0);
    expect(noIncome.trace.assumptions.join(" ")).toMatch(/No income is recorded/);
  });

  it("puts the whole pool on the last day of the month", () => {
    const plan = computeDailyPlan(base({ today: "2026-11-30" }));
    expect(plan.daysRemaining).toBe(1);
    expect(plan.dailyLimitMinor).toBe(20_000 * R);
    expect(plan.tomorrowLimitMinor).toBeNull();
  });

  it("returns a trace with inputs, formula, steps, assumptions and evidence (ENG-2)", () => {
    const plan = computeDailyPlan(base({ transactions: [txn({ id: "abc", occurredAt: "2026-11-13", amountMinor: 100 * R })] }));
    expect(plan.trace.formula).toMatch(/daysRemaining/);
    expect(plan.trace.inputs.map((i) => i.key)).toEqual(
      expect.arrayContaining(["plannedIncome", "commitments", "savingsTarget", "spentBeforeToday", "daysRemaining"]),
    );
    expect(plan.trace.steps.at(-2)!.value).toBe(plan.dailyLimitMinor);
    expect(plan.trace.assumptions.length).toBeGreaterThan(3);
    expect(plan.trace.evidence).toEqual([{ transactionId: "abc", bucket: "spend", countedMinor: 100 * R }]);
  });

  it("property: the limit never exceeds the pool and is a whole number of rupees", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 * R }),
        fc.integer({ min: 0, max: 1_000_000 * R }),
        fc.integer({ min: 1, max: 28 }),
        fc.array(fc.integer({ min: 1, max: 100_000 * R }), { maxLength: 20 }),
        (income, savings, day, amounts) => {
          const today = `2026-02-${String(day).padStart(2, "0")}`;
          const plan = computeDailyPlan({
            today,
            plannedIncomeMinor: income,
            commitments: [],
            savingsTargetMinor: savings,
            transactions: amounts.map((a, i) => txn({ id: `p${i}`, occurredAt: `2026-02-${String(1 + (i % day)).padStart(2, "0")}`, amountMinor: a })),
          });
          expect(plan.dailyLimitMinor % 100).toBe(0);
          expect(plan.dailyLimitMinor).toBeGreaterThanOrEqual(0);
          expect(plan.dailyLimitMinor * plan.daysRemaining).toBeLessThanOrEqual(Math.max(0, step(plan, "pool") as number));
        },
      ),
    );
  });
});

describe("explainPlanChange (ENG-2: why did my limit change?)", () => {
  it("attributes the change to inputs and the effects sum exactly to the delta", () => {
    const yesterday = computeDailyPlan(base({ today: "2026-11-13" }));
    const today = computeDailyPlan(
      base({
        transactions: [
          txn({ occurredAt: "2026-11-13", amountMinor: 2_000 * R, description: "Dinner" }),
          txn({ occurredAt: "2026-11-13", amountMinor: 1_000 * R, tag: "social" }),
        ],
        savingsTargetMinor: 12_000 * R,
      }),
    );
    const change = explainPlanChange(yesterday, today);
    expect(change.fromLimitMinor).toBe(yesterday.dailyLimitMinor);
    expect(change.toLimitMinor).toBe(today.dailyLimitMinor);
    expect(change.reasons.reduce((s, r) => s + r.effectOnLimitMinor, 0)).toBe(change.deltaMinor);
    expect(change.reasons.map((r) => r.key)).toEqual(["savings", "exceptions", "spentBeforeToday", "daysRemaining"]);
    expect(change.fromLimitMinor).toBe(1_111 * R);
    expect(change.toLimitMinor).toBe(941 * R);
    expect(change.reasons.find((r) => r.key === "spentBeforeToday")!.text).toBe("You spent ₹2,000 on everyday items since 2026-11-13.");
    expect(change.reasons.find((r) => r.key === "daysRemaining")!.text).toMatch(/1 fewer day left/);
  });

  it("explains a new month as a reset", () => {
    const change = explainPlanChange(computeDailyPlan(base({ today: "2026-10-31" })), computeDailyPlan(base({ today: "2026-11-01" })));
    expect(change.reasons).toHaveLength(1);
    expect(change.reasons[0]!.key).toBe("period");
    expect(change.reasons[0]!.effectOnLimitMinor).toBe(change.deltaMinor);
  });

  it("reports no reasons when nothing changed", () => {
    const p = computeDailyPlan(base());
    expect(explainPlanChange(p, p).reasons).toEqual([]);
  });

  it("describes decreases too", () => {
    const a = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-10", amountMinor: 500 * R })] }));
    const b = computeDailyPlan(base({ plannedIncomeMinor: 49_000 * R, commitments: [], savingsTargetMinor: 9_000 * R }));
    const texts = explainPlanChange(a, b).reasons.map((r) => r.text);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Income used in the plan went down by ₹1,000.",
        "Your monthly commitments went down by ₹20,000.",
        expect.stringMatching(/₹1,000 less is set aside/),
        "₹500 of earlier spending was removed or re-categorised.",
      ]),
    );
  });

  it("limitFromComponents matches the engine", () => {
    const p = computeDailyPlan(base({ transactions: [txn({ occurredAt: "2026-11-03", amountMinor: 777 * R })] }));
    expect(
      limitFromComponents({
        income: p.incomeMinor,
        commitments: p.commitmentsMinor,
        savings: p.savingsMinor,
        exceptions: p.exceptionsMinor,
        spentBeforeToday: p.spentBeforeTodayMinor,
        daysRemaining: p.daysRemaining,
      }),
    ).toBe(p.dailyLimitMinor);
  });
});

describe("simulateSpend (decision simulator on the same engine)", () => {
  it("shows the effect of a purchase today without storing it", () => {
    const input = base();
    const sim = simulateSpend(input, { amountMinor: 500 * R });
    expect(sim.before.leftTodayMinor).toBe(1_176 * R);
    expect(sim.after.leftTodayMinor).toBe(676 * R);
    expect(sim.affordableToday).toBe(true);
    expect(sim.affordableThisPeriod).toBe(true);
    expect(input.transactions).toHaveLength(0);

    const big = simulateSpend(input, { amountMinor: 25_000 * R });
    expect(big.affordableToday).toBe(false);
    expect(big.affordableThisPeriod).toBe(false);
  });

  it("treats a tagged purchase as an exception", () => {
    const sim = simulateSpend(base(), { amountMinor: 5_000 * R, tag: "medical" });
    expect(sim.after.exceptionsMinor).toBe(5_000 * R);
    expect(sim.after.dailyLimitMinor).toBe(sim.before.dailyLimitMinor);
    expect(sim.affordableToday).toBe(true);
  });

  it("rejects bad amounts", () => {
    expect(() => simulateSpend(base(), { amountMinor: 0 })).toThrow(RangeError);
    expect(() => simulateSpend(base(), { amountMinor: 1.5 })).toThrow(TypeError);
  });
});
