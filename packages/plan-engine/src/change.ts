import type { DailyPlan, PlanChange, PlanChangeReason } from "@afi/shared-types";
import { floorDiv, formatRupees, roundDownToRupee } from "./money.js";

interface Components {
  income: number;
  commitments: number;
  savings: number;
  exceptions: number;
  spentBeforeToday: number;
  daysRemaining: number;
}

function components(p: DailyPlan): Components {
  return {
    income: p.incomeMinor,
    commitments: p.commitmentsMinor,
    savings: p.savingsMinor,
    exceptions: p.exceptionsMinor,
    spentBeforeToday: p.spentBeforeTodayMinor,
    daysRemaining: p.daysRemaining,
  };
}

/** Same arithmetic as computeDailyPlan, over the summarised components. */
export function limitFromComponents(c: Components): number {
  const pool = c.income - c.commitments - c.savings - c.exceptions - c.spentBeforeToday;
  return roundDownToRupee(pool > 0 ? floorDiv(pool, c.daysRemaining) : 0);
}

const ORDER: (keyof Components)[] = ["income", "commitments", "savings", "exceptions", "spentBeforeToday", "daysRemaining"];

function describe(key: keyof Components, from: number, to: number, fromDate: string): string {
  const d = to - from;
  const amt = formatRupees(Math.abs(d));
  switch (key) {
    case "income":
      return d > 0 ? `Income used in the plan went up by ${amt}.` : `Income used in the plan went down by ${amt}.`;
    case "commitments":
      return d > 0 ? `Your monthly commitments went up by ${amt}.` : `Your monthly commitments went down by ${amt}.`;
    case "savings":
      return d > 0
        ? `${amt} more is set aside for savings.`
        : `${amt} less is set aside for savings (savings target lowered or exception spending absorbed).`;
    case "exceptions":
      return d > 0 ? `${amt} of exception-tagged spending was recorded.` : `${amt} of exception-tagged spending was removed.`;
    case "spentBeforeToday":
      return d > 0
        ? `You spent ${amt} on everyday items since ${fromDate}.`
        : `${amt} of earlier spending was removed or re-categorised.`;
    case "daysRemaining":
      return d < 0
        ? `${Math.abs(d)} fewer day${Math.abs(d) === 1 ? "" : "s"} left in the month (${to} instead of ${from}).`
        : `${d} more day${d === 1 ? "" : "s"} left in the month (${to} instead of ${from}).`;
  }
}

/**
 * Explains why the daily limit moved between two plans, using only their
 * traces. Each input is swapped from `before` to `after` in a fixed order and
 * the limit recomputed; the per-input effects therefore sum exactly to the
 * total change.
 */
export function explainPlanChange(before: DailyPlan, after: DailyPlan): PlanChange {
  const delta = after.dailyLimitMinor - before.dailyLimitMinor;
  const base = {
    fromDate: before.date,
    fromLimitMinor: before.dailyLimitMinor,
    toLimitMinor: after.dailyLimitMinor,
    deltaMinor: delta,
  };

  if (before.periodStart !== after.periodStart) {
    return {
      ...base,
      reasons: [
        {
          key: "period",
          text: `A new month started on ${after.periodStart}, so the plan reset to this month's income, commitments and savings.`,
          effectOnLimitMinor: delta,
        },
      ],
    };
  }

  const from = components(before);
  const to = components(after);
  const current: Components = { ...from };
  let previousLimit = limitFromComponents(current);
  const reasons: PlanChangeReason[] = [];

  for (const key of ORDER) {
    if (from[key] === to[key]) continue;
    current[key] = to[key];
    const limit = limitFromComponents(current);
    reasons.push({ key, text: describe(key, from[key], to[key], before.date), effectOnLimitMinor: limit - previousLimit });
    previousLimit = limit;
  }

  return { ...base, reasons };
}
