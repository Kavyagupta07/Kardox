import { Router } from "express";
import type { DashboardResponse, Insight } from "@afi/shared-types";
import { computeSummary } from "@afi/financial-engine";
import { asyncHandler } from "../lib/http.js";
import { buildSnapshot, getProfile } from "../services/profile.js";
import type { Store } from "../store/store.js";

function formatRupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function buildInsights(
  summary: ReturnType<typeof computeSummary>,
  topCategory: { category: string; amount: number } | null,
): Insight[] {
  const insights: Insight[] = [];

  if (summary.emergencyBufferMonths != null) {
    if (summary.emergencyBufferMonths >= 6) {
      insights.push({
        id: "buffer-strong",
        tone: "positive",
        title: "Solid emergency buffer",
        detail: `Your liquid funds cover about ${summary.emergencyBufferMonths} months of essential expenses.`,
      });
    } else if (summary.emergencyBufferMonths < 3) {
      insights.push({
        id: "buffer-thin",
        tone: "attention",
        title: "Thin emergency buffer",
        detail: `Liquid funds cover only ${summary.emergencyBufferMonths} months of essentials. Aim for 3–6 months.`,
      });
    }
  }

  if (summary.savingsRatePct != null) {
    if (summary.savingsRatePct >= 20) {
      insights.push({
        id: "savings-strong",
        tone: "positive",
        title: `Saving ${summary.savingsRatePct}% of income`,
        detail: "That is a healthy margin — most planning targets land near 15–20%.",
      });
    } else if (summary.savingsRatePct < 0) {
      insights.push({
        id: "savings-negative",
        tone: "attention",
        title: "Spending exceeds income",
        detail: "Your outflow is higher than your income this period. This is common and fixable — start with the largest category.",
      });
    } else if (summary.savingsRatePct < 10) {
      insights.push({
        id: "savings-low",
        tone: "attention",
        title: `Saving ${summary.savingsRatePct}% of income`,
        detail: "A small increase in monthly savings compounds meaningfully over a goal timeline.",
      });
    }
  }

  if (summary.monthlyIncome > 0 && summary.monthlyDebtPayments > 0) {
    const share = Math.round((summary.monthlyDebtPayments / summary.monthlyIncome) * 100);
    if (share >= 40) {
      insights.push({
        id: "debt-share-high",
        tone: "attention",
        title: `EMIs use ${share}% of income`,
        detail: "Debt above 40% of income leaves little room for goals and surprises.",
      });
    }
  }

  if (topCategory) {
    insights.push({
      id: "top-category",
      tone: "neutral",
      title: `Largest expense: ${topCategory.category}`,
      detail: `You spend about ${formatRupees(topCategory.amount)} per month on ${topCategory.category}.`,
    });
  }

  return insights.slice(0, 4);
}

export function dashboardRouter(
  store: Store,
  requireAuth: ReturnType<typeof import("../middleware/auth.js").makeRequireAuth>,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const snapshot = buildSnapshot(store, req.userId!);
      const profile = getProfile(store, req.userId!);
      const summary = computeSummary(snapshot);

      if (summary.monthlyIncome <= 0) {
        summary.savingsRatePct = null;
      }

      const byCategory = new Map<string, number>();
      for (const e of snapshot.expenses) {
        const monthly =
          e.frequency === "annual"
            ? e.amount / 12
            : e.frequency === "weekly"
              ? (e.amount * 52) / 12
              : e.frequency === "daily"
                ? (e.amount * 365.25) / 12
                : e.frequency === "one_time"
                  ? 0
                  : e.amount;
        byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + monthly);
      }
      const topCategory =
        byCategory.size > 0
          ? Array.from(byCategory.entries())
              .map(([category, amount]) => ({ category, amount: Math.round(amount) }))
              .sort((a, b) => b.amount - a.amount)[0]!
          : null;

      const recentTransactions = [...(store.read().transactions[req.userId!] ?? [])]
        .filter((t) => !t.deletedAt)
        .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1))
        .slice(0, 6);

      const response: DashboardResponse = {
        metrics: {
          totalAssets: summary.totalAssets,
          totalLiabilities: summary.totalLiabilities,
          netWorth: summary.netWorth,
          monthlyIncome: summary.monthlyIncome,
          monthlyExpenses: summary.monthlyExpenses,
          monthlyDebtPayments: summary.monthlyDebtPayments,
          availableCashFlow: summary.availableCashFlow,
          savingsRatePct: summary.savingsRatePct,
          emergencyBufferMonths: summary.emergencyBufferMonths,
          monthlyIncomeIsEstimate: summary.monthlyIncomeIsEstimate,
          asOf: new Date().toISOString(),
        },
        completeness: profile.completeness,
        goals: snapshot.goals,
        recentTransactions,
        insights: buildInsights(summary, topCategory),
        warnings:
          summary.monthlyIncome <= 0
            ? ["Add an income source to unlock savings-rate and goal calculations."]
            : [],
      };
      res.json(response);
    }),
  );

  return router;
}
