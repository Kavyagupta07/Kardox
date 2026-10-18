import type { FinancialSnapshot } from "@afi/shared-types";
import {
  allAssets,
  availableCashFlow,
  emergencyBufferMonths,
  liquidFunds,
  monthlyDebtPayments,
  monthlyExpenses,
  monthlyIncome,
  netWorth,
  savingsRatePct,
} from "./core.js";

export interface FinancialSummary {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  monthlyIncome: number;
  monthlyIncomeIsEstimate: boolean;
  monthlyExpenses: number;
  essentialMonthlyExpenses: number;
  monthlyDebtPayments: number;
  availableCashFlow: number;
  savingsRatePct: number | null;
  emergencyBufferMonths: number | null;
  liquidFunds: number;
}

/** Single deterministic entry point for all dashboard/summary figures. */
export function computeSummary(snapshot: FinancialSnapshot): FinancialSummary {
  const totals = netWorth(allAssets(snapshot), snapshot.liabilities);
  const income = monthlyIncome(snapshot.income);
  const expenses = monthlyExpenses(snapshot.expenses);
  const debt = monthlyDebtPayments(snapshot.liabilities);
  const cashFlow = availableCashFlow(income.total, expenses.total, debt);
  const liquid = liquidFunds(snapshot);

  return {
    totalAssets: totals.totalAssets,
    totalLiabilities: totals.totalLiabilities,
    netWorth: totals.netWorth,
    monthlyIncome: income.total,
    monthlyIncomeIsEstimate: income.isEstimate,
    monthlyExpenses: expenses.total,
    essentialMonthlyExpenses: expenses.essentialTotal,
    monthlyDebtPayments: debt,
    availableCashFlow: cashFlow,
    savingsRatePct: savingsRatePct(income.total, expenses.total, debt),
    emergencyBufferMonths: emergencyBufferMonths(liquid, expenses.essentialTotal),
    liquidFunds: liquid,
  };
}
