import type {
  Account,
  Asset,
  ExpenseItem,
  FinancialSnapshot,
  IncomeSource,
  Liability,
  Paise,
} from "@afi/shared-types";
import { roundPaise } from "@afi/shared-types";
import { normaliseAll, toMonthly } from "./frequency.js";

export interface TotalsResult {
  totalAssets: Paise;
  totalLiabilities: Paise;
  netWorth: Paise;
}

export function netWorth(
  assets: ReadonlyArray<Pick<Asset, "estimatedValue">>,
  liabilities: ReadonlyArray<Pick<Liability, "balance">>,
): TotalsResult {
  const assetSum = assets.reduce((s, a) => s + a.estimatedValue, 0);
  const liabSum = liabilities.reduce((s, l) => s + l.balance, 0);
  return {
    totalAssets: roundPaise(assetSum),
    totalLiabilities: roundPaise(liabSum),
    netWorth: roundPaise(assetSum - liabSum),
  };
}

export function allAssets(snapshot: FinancialSnapshot): Array<Pick<Asset, "estimatedValue">> {
  const accountsAsAssets = snapshot.accounts.map((a) => ({ estimatedValue: a.balance }));
  const investmentsAsAssets = snapshot.investments.map((i) => ({
    estimatedValue: i.currentValue,
  }));
  return [...snapshot.assets, ...accountsAsAssets, ...investmentsAsAssets];
}

export interface MonthlyIncomeResult {
  total: Paise;
  isEstimate: boolean;
}

export function monthlyIncome(sources: ReadonlyArray<IncomeSource>): MonthlyIncomeResult {
  const recurring = sources.filter((s) => s.frequency !== "one_time");
  return {
    total: roundPaise(normaliseAll(recurring)),
    isEstimate: recurring.some((s) => s.variability === "irregular"),
  };
}

export interface MonthlyExpenseResult {
  total: Paise;
  essentialTotal: Paise;
}

export function monthlyExpenses(items: ReadonlyArray<ExpenseItem>): MonthlyExpenseResult {
  const recurring = items.filter((e) => e.frequency !== "one_time");
  return {
    total: roundPaise(normaliseAll(recurring)),
    essentialTotal: roundPaise(
      recurring
        .filter((e) => e.essential)
        .reduce((s, e) => s + toMonthly(e.amount, e.frequency), 0),
    ),
  };
}

export function liquidFunds(snapshot: FinancialSnapshot): Paise {
  const accountCash = snapshot.accounts
    .filter((a: Account) => a.type === "savings" || a.type === "current" || a.type === "cash" || a.type === "wallet")
    .reduce((s, a) => s + a.balance, 0);
  const liquidAssets = snapshot.assets
    .filter((a) => a.liquidity === "liquid")
    .reduce((s, a) => s + a.estimatedValue, 0);
  return roundPaise(accountCash + liquidAssets);
}

export function monthlyDebtPayments(liabilities: ReadonlyArray<Liability>): Paise {
  return roundPaise(
    liabilities.reduce((sum, l) => {
      if (l.emi != null) return sum + l.emi;
      if (l.remainingMonths != null && l.remainingMonths > 0 && l.annualRatePct >= 0) {
        return sum + approximateEmi(l.balance, l.annualRatePct, l.remainingMonths);
      }
      return sum;
    }, 0),
  );
}

export function availableCashFlow(
  income: Paise,
  expenses: Paise,
  debtPayments: Paise,
): Paise {
  return roundPaise(income - expenses - debtPayments);
}

export function savingsRatePct(
  income: Paise,
  expenses: Paise,
  debtPayments: Paise,
): number | null {
  if (income <= 0) return null;
  const flow = availableCashFlow(income, expenses, debtPayments);
  return Math.round((flow / income) * 1000) / 10;
}

export function emergencyBufferMonths(
  liquid: Paise,
  essentialMonthlyExpenses: Paise,
): number | null {
  if (essentialMonthlyExpenses <= 0) return null;
  return Math.round((liquid / essentialMonthlyExpenses) * 10) / 10;
}

/** Internal approximate EMI used when a liability lacks an explicit EMI value. */
function approximateEmi(principal: Paise, annualRatePct: number, months: number): number {
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / months;
  const pow = Math.pow(1 + r, months);
  return (principal * r * pow) / (pow - 1);
}
