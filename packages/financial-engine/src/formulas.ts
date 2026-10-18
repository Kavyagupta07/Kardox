/**
 * Central registry of formula identifiers. Every metric surfaced to a user
 * must reference one of these so its provenance is auditable.
 */
export const FORMULA_VERSION = "1.0.0";

export const FORMULAS = {
  "FE-NETWORTH-1": "Net worth = sum(asset values) - sum(outstanding liabilities)",
  "FE-ASSETSUM-1": "Total assets = sum(included asset values) + liquid account balances",
  "FE-LIABSUM-1": "Total liabilities = sum(outstanding balances)",
  "FE-INCOME-MONTHLY-1":
    "Monthly income = sum(normalise(amount, frequency)); one-off items excluded, irregular flagged as estimate",
  "FE-EXPENSE-MONTHLY-1": "Monthly expenses = sum(normalise(amount, frequency))",
  "FE-ESSENTIAL-MONTHLY-1": "Essential monthly expenses = sum(normalise(amount, frequency)) where essential = true",
  "FE-LIQUID-1": "Liquid funds = cash-like accounts + liquid assets",
  "FE-DEBT-PAYMENTS-1":
    "Monthly debt payments = sum(known EMI) + derived EMI for liabilities missing an EMI",
  "FE-CASHFLOW-1": "Available cash flow = monthly income - monthly expenses - monthly debt payments",
  "FE-SAVINGS-RATE-1": "Savings rate = available cash flow / monthly income (undefined when income = 0)",
  "FE-EMERGENCY-BUFFER-1":
    "Emergency buffer (months) = liquid funds / essential monthly expenses (undefined when essential expenses = 0)",
  "FE-EMI-1":
    "EMI = P x r x (1+r)^n / ((1+r)^n - 1), r = annualRate/12/100; when r = 0, EMI = P / n",
  "FE-TOTAL-INTEREST-1": "Total interest = (EMI x n) - principal",
  "FE-AFFORDABILITY-1": "Cash after purchase = liquid funds - purchase price",
  "FE-CASHVSLOAN-1":
    "Loan total cost = down payment + principal + total interest + fees; cash retained = liquid funds - down payment",
  "FE-WAIT-PROJECTION-1":
    "Projected savings = current liquid funds + monthly surplus x months (explicit projection, not a guarantee)",
  "FE-MONTHS-TO-AFFORD-1":
    "Months to afford = ceil((price - current savings) / monthly surplus), requires surplus > 0",
  "FE-GOAL-CONTRIB-1":
    "Required monthly contribution = (target - current) / months, or sinking-fund formula when a return is assumed",
  "FE-EXPENSE-CHANGE-1":
    "Monthly cash-flow delta = new monthly spend - current monthly spend; totals scale by duration",
} as const;

export type FormulaId = keyof typeof FORMULAS;

export function describeFormula(id: FormulaId): string {
  return FORMULAS[id];
}
