import { toMonthly } from "@afi/financial-engine";
import { computeDailyPlan, explainPlanChange } from "@afi/plan-engine";
import type { DailyPlan, PlanCommitment, PlanInput, PlanSettings, PlanTodayResponse } from "@afi/shared-types";
import { ApiError } from "../lib/errors.js";
import { emptyProfile } from "../store/db.js";
import type { Store } from "../store/store.js";
import { activeTransactions } from "./ingestion.js";

const MAX_SNAPSHOTS = 62;

export function getPlanSettings(store: Store, userId: string): PlanSettings {
  return store.read().planSettings[userId] ?? { savingsTargetMinor: 0 };
}

/**
 * Resolves "today". The client sends its local date because the user's day
 * (IST) and the server's (often UTC) can differ; it must be within one day of
 * the server's UTC date so a client cannot plan against an arbitrary date.
 */
export function resolveToday(clientDate: string | undefined, now: Date = new Date()): string {
  const server = now.toISOString().slice(0, 10);
  if (!clientDate) return server;
  const diff = Math.abs(Date.parse(`${clientDate}T00:00:00Z`) - Date.parse(`${server}T00:00:00Z`));
  if (!Number.isFinite(diff) || diff > 86_400_000) throw ApiError.badRequest("date must be within one day of today");
  return clientDate;
}

/** Maps the user's profile into engine input. The engine never sees where data came from. */
export function buildPlanInput(store: Store, userId: string, today: string): PlanInput {
  const db = store.read();
  const profile = db.profiles[userId] ?? emptyProfile();

  const plannedIncomeMinor = profile.income.reduce((s, i) => s + toMonthly(i.amount, i.frequency), 0);

  const commitments: PlanCommitment[] = [
    ...profile.expenses
      .filter((e) => e.essential && e.frequency !== "one_time")
      .map((e) => ({ label: e.label, category: e.category, amountMinor: toMonthly(e.amount, e.frequency) })),
    ...profile.liabilities
      .filter((l) => (l.emi ?? 0) > 0)
      .map((l) => ({ label: `${l.label} EMI`, category: "Loan EMI", amountMinor: l.emi! })),
    ...profile.insurance
      .filter((p) => p.frequency !== "one_time")
      .map((p) => ({ label: `${p.type.replace(/_/g, " ")} insurance`, category: "Insurance", amountMinor: toMonthly(p.premium, p.frequency) })),
  ];

  return {
    today,
    plannedIncomeMinor,
    commitments,
    savingsTargetMinor: getPlanSettings(store, userId).savingsTargetMinor,
    transactions: activeTransactions(store, userId).map((t) => ({
      id: t.id,
      occurredAt: t.occurredAt,
      amountMinor: t.amountMinor,
      direction: t.direction,
      description: t.description,
      category: t.category,
      tag: t.tag,
    })),
  };
}

/** Computes today's plan, stores it as the snapshot for its date and explains the change since the last earlier snapshot. */
export function planForToday(store: Store, userId: string, today: string): PlanTodayResponse {
  const input = buildPlanInput(store, userId, today);
  const plan = computeDailyPlan(input);

  const previous = store.update((db) => {
    const list = (db.planSnapshots[userId] ??= []);
    const earlier = [...list].reverse().find((p) => p.date < plan.date) ?? null;
    const sameDay = list.findIndex((p) => p.date === plan.date);
    if (sameDay >= 0) list[sameDay] = plan;
    else list.push(plan);
    list.sort((a, b) => (a.date < b.date ? -1 : 1));
    if (list.length > MAX_SNAPSHOTS) list.splice(0, list.length - MAX_SNAPSHOTS);
    return earlier;
  });

  return {
    plan,
    change: previous ? explainPlanChange(previous, plan) : null,
    settings: getPlanSettings(store, userId),
    basis: {
      hasIncome: input.plannedIncomeMinor > 0 || plan.incomeMinor > 0,
      commitmentCount: input.commitments.length,
      transactionCount: input.transactions.length,
    },
  };
}

export function latestSnapshot(store: Store, userId: string): DailyPlan | null {
  const list = store.read().planSnapshots[userId] ?? [];
  return list.at(-1) ?? null;
}
