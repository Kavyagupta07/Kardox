import type {
  DecisionResult,
  ScenarioType,
  WarningSeverity,
} from "@afi/shared-types";
import { FORMULA_VERSION } from "@afi/financial-engine";
import {
  emergencyBufferMonths,
  futureValue,
  loanCost,
  monthsToAfford,
  requiredMonthlyContribution,
} from "@afi/financial-engine";
import type { ScenarioParamsMap } from "@afi/validation";
import {
  assumption,
  buildScenario,
  createContext,
  evidence,
  formatRupees,
  metric,
  moneyMetric,
  monthsBetween,
  monthsMetric,
  pctMetric,
  warning,
  type BuildContext,
  type BuildOptions,
} from "./context.js";
import type { FinancialSnapshot } from "@afi/shared-types";

function assemble(
  ctx: BuildContext,
  type: ScenarioType,
  question: string,
  scenarios: DecisionResult["scenarios"],
  warnings: DecisionResult["warnings"],
  missingInputs: string[] = [],
): DecisionResult {
  return {
    decisionId: ctx.options.decisionId,
    type,
    question,
    dataSnapshotId: ctx.snapshot.id,
    generatedAt: ctx.options.now.toISOString(),
    formulaVersion: FORMULA_VERSION,
    dataQuality: ctx.dataQuality,
    scenarios,
    warnings,
    missingInputs,
  };
}

const LIQUID_ASSET_NOTE =
  "Liquid funds are estimated from cash-like accounts and assets marked liquid.";

export function affordability(
  ctx: BuildContext,
  params: ScenarioParamsMap["affordability"],
): DecisionResult {
  const { purchaseLabel, purchasePrice } = params;
  const liquid = ctx.summary.liquidFunds;
  const surplus = ctx.summary.availableCashFlow;
  const essential = ctx.summary.essentialMonthlyExpenses;
  const cashAfter = liquid - purchasePrice;
  const bufferAfter = emergencyBufferMonths(Math.max(0, cashAfter), essential);

  const warnings: DecisionResult["warnings"] = [];
  if (cashAfter < 0) {
    warnings.push(
      warning(
        "critical",
        `Your liquid funds fall ${formatRupees(-cashAfter)} short of ${purchaseLabel}. This purchase is not affordable from cash alone right now.`,
      ),
    );
  } else if (bufferAfter != null && bufferAfter < 3) {
    warnings.push(
      warning(
        "warning",
        `After buying ${purchaseLabel}, your emergency buffer drops to ${bufferAfter} month(s) of essential expenses. Consider keeping at least 3–6 months.`,
      ),
    );
  }
  if (surplus <= 0) {
    warnings.push(
      warning("warning", "Your monthly cash flow is not positive, so you cannot rebuild savings quickly."),
    );
  }

  const scenario = buildScenario(
    "affordability",
    "Cash affordability check",
    cashAfter >= 0
      ? `You could pay for ${purchaseLabel} in cash and keep ${formatRupees(cashAfter)} liquid.`
      : `You are ${formatRupees(-cashAfter)} short of paying for ${purchaseLabel} in cash.`,
    [
      moneyMetric("cashAfterPurchase", cashAfter, "FE-AFFORDABILITY-1"),
      moneyMetric("purchasePrice", purchasePrice, "FE-AFFORDABILITY-1"),
      moneyMetric("liquidFunds", liquid, "FE-LIQUID-1"),
      moneyMetric("monthlySurplus", surplus, "FE-CASHFLOW-1"),
      ...(bufferAfter != null
        ? [monthsMetric("emergencyBufferAfterMonths", bufferAfter, "FE-EMERGENCY-BUFFER-1")]
        : []),
    ],
    [
      assumption("Purchase price", formatRupees(purchasePrice)),
      assumption("Assumes no change to income or expenses", "held constant", true),
    ],
    [LIQUID_ASSET_NOTE, "Does not model the loan alternative — run 'Cash vs loan' to compare."],
  );

  return assemble(ctx, "affordability", `Can I afford ${purchaseLabel}?`, [scenario], warnings);
}

export function cashVsLoan(
  ctx: BuildContext,
  params: ScenarioParamsMap["cash_vs_loan"],
): DecisionResult {
  const { purchaseLabel, price, downPayment, annualRatePct, tenureMonths, fees } = params;
  const liquid = ctx.summary.liquidFunds;
  const surplus = ctx.summary.availableCashFlow;
  const principal = Math.max(0, price - downPayment);
  const warnings: DecisionResult["warnings"] = [];

  const cashRetainedCash = liquid - price;
  const cashScenario = buildScenario(
    "pay_cash",
    "A · Pay in full",
    `Pay ${formatRupees(price)} up front, leaving ${formatRupees(cashRetainedCash)} liquid.`,
    [
      moneyMetric("upfrontCost", price, "FE-AFFORDABILITY-1"),
      moneyMetric("cashRetained", cashRetainedCash, "FE-AFFORDABILITY-1"),
      moneyMetric("totalCost", price, "FE-AFFORDABILITY-1"),
      moneyMetric("monthlyOutflow", 0, "FE-CASHFLOW-1"),
    ],
    [assumption("Payment", "one-time full payment")],
  );

  const cost = loanCost({ principal, annualRatePct, months: tenureMonths });
  const upfront = downPayment + fees;
  const totalCost = upfront + cost.totalPayment;
  const cashRetainedLoan = liquid - upfront;
  const surplusAfterEmi = surplus - cost.emi;

  const loanScenario = buildScenario(
    "take_loan",
    "B · Finance with a loan",
    `Down payment ${formatRupees(downPayment)} + EMI ${formatRupees(cost.emi)} for ${tenureMonths} months.`,
    [
      moneyMetric("downPayment", downPayment, "FE-CASHVSLOAN-1"),
      moneyMetric("fees", fees, "FE-CASHVSLOAN-1"),
      moneyMetric("principal", principal, "FE-CASHVSLOAN-1"),
      moneyMetric("emi", cost.emi, "FE-EMI-1"),
      moneyMetric("totalInterest", cost.totalInterest, "FE-TOTAL-INTEREST-1"),
      moneyMetric("totalCost", totalCost, "FE-CASHVSLOAN-1"),
      moneyMetric("cashRetained", cashRetainedLoan, "FE-CASHVSLOAN-1"),
      moneyMetric("monthlyOutflow", cost.emi, "FE-EMI-1"),
      moneyMetric("monthlySurplusAfterEmi", surplusAfterEmi, "FE-CASHFLOW-1"),
    ],
    [
      assumption("Interest rate", `${annualRatePct}% p.a.`),
      assumption("Tenure", `${tenureMonths} months`),
      assumption("Up-front fees", formatRupees(fees)),
      assumption("EMI", "derived from principal, rate and tenure", true),
    ],
    ["Assumes a fixed rate; floating rates can change the EMI and total interest."],
  );

  if (principal <= 0) {
    warnings.push(
      warning("info", "Down payment covers the full price — the loan option is not needed."),
    );
  }
  if (cashRetainedCash < 0) {
    warnings.push(
      warning("critical", "You cannot pay in full from liquid funds; the loan option may be required."),
    );
  }
  if (surplusAfterEmi < 0) {
    warnings.push(
      warning("critical", `The EMI exceeds your monthly surplus by ${formatRupees(-surplusAfterEmi)}.`),
    );
  } else if (cost.emi > surplus * 0.4) {
    warnings.push(
      warning("warning", "This EMI would use more than 40% of your monthly surplus."),
    );
  }

  return assemble(
    ctx,
    "cash_vs_loan",
    `Should I pay cash or take a loan for ${purchaseLabel}?`,
    [cashScenario, loanScenario],
    warnings,
  );
}

export function buyNowVsWait(
  ctx: BuildContext,
  params: ScenarioParamsMap["buy_now_vs_wait"],
): DecisionResult {
  const { purchaseLabel, price, waitMonths, assumedReturnPct } = params;
  const liquid = ctx.summary.liquidFunds;
  const surplus = ctx.summary.availableCashFlow;
  const cashAfterNow = liquid - price;
  const projected = futureValue(liquid, surplus, waitMonths, assumedReturnPct);
  const cashAfterWait = projected - price;
  const monthsNeeded = monthsToAfford(price, liquid, surplus);

  const warnings: DecisionResult["warnings"] = [];
  if (monthsNeeded == null) {
    warnings.push(
      warning("warning", "At the current monthly surplus you cannot save up to this price."),
    );
  }

  const nowScenario = buildScenario(
    "buy_now",
    "A · Buy now",
    `Buy ${purchaseLabel} now and keep ${formatRupees(cashAfterNow)} liquid.`,
    [
      moneyMetric("price", price, "FE-AFFORDABILITY-1"),
      moneyMetric("cashAfterPurchase", cashAfterNow, "FE-AFFORDABILITY-1"),
    ],
    [assumption("Price today", formatRupees(price))],
  );

  const waitScenario = buildScenario(
    "wait",
    `B · Wait ${waitMonths} month(s)`,
    `Projected savings reach ${formatRupees(projected)}, leaving ${formatRupees(cashAfterWait)} after purchase.`,
    [
      moneyMetric("projectedSavings", projected, "FE-WAIT-PROJECTION-1"),
      moneyMetric("cashAfterPurchase", cashAfterWait, "FE-WAIT-PROJECTION-1"),
      ...(monthsNeeded != null
        ? [monthsMetric("monthsToAfford", monthsNeeded, "FE-MONTHS-TO-AFFORD-1")]
        : []),
    ],
    [
      assumption("Wait period", `${waitMonths} months`),
      assumption("Monthly surplus", formatRupees(surplus)),
      assumption("Assumed return", `${assumedReturnPct}% p.a.`, assumedReturnPct !== 0),
      assumption("Price unchanged while waiting", "held constant", true),
    ],
    [
      "This is a projection, not a promise. Prices, income and expenses will change.",
      "Return assumptions are illustrative and never guaranteed.",
    ],
  );

  return assemble(
    ctx,
    "buy_now_vs_wait",
    `Should I buy ${purchaseLabel} now or wait?`,
    [nowScenario, waitScenario],
    warnings,
  );
}

export function goalContribution(
  ctx: BuildContext,
  params: ScenarioParamsMap["goal_contribution"],
): DecisionResult {
  const surplus = ctx.summary.availableCashFlow;
  const goal = params.goalId
    ? ctx.snapshot.goals.find((g) => g.id === params.goalId)
    : undefined;

  const title = goal?.title ?? params.title ?? "this goal";
  const target = goal?.targetAmount ?? params.targetAmount ?? 0;
  const current = goal?.currentSaved ?? 0;
  const targetDateIso = goal?.targetDate ?? params.targetDate ?? ctx.options.now.toISOString();
  const targetDate = new Date(targetDateIso);
  const months = monthsBetween(ctx.options.now, targetDate);
  const assumedReturnPct = params.assumedReturnPct;

  const required = requiredMonthlyContribution(target, current, months, assumedReturnPct);
  const shortfall = Math.max(0, required - surplus);
  const warnings: DecisionResult["warnings"] = [];
  if (shortfall > 0) {
    warnings.push(
      warning(
        "warning",
        `You would need ${formatRupees(shortfall)} more per month than your current surplus to stay on track.`,
      ),
    );
  }

  const scenarios = [
    buildScenario(
      "required",
      "Required monthly contribution",
      `Save ${formatRupees(required)} per month for ${months} months to reach ${formatRupees(target)}.`,
      [
        moneyMetric("targetAmount", target, "FE-GOAL-CONTRIB-1"),
        moneyMetric("currentSaved", current, "FE-GOAL-CONTRIB-1"),
        moneyMetric("requiredMonthly", required, "FE-GOAL-CONTRIB-1"),
        moneyMetric("monthlySurplus", surplus, "FE-CASHFLOW-1"),
        moneyMetric("monthlyShortfall", shortfall, "FE-CASHFLOW-1"),
        monthsMetric("months", months, "FE-GOAL-CONTRIB-1"),
      ],
      [
        assumption("Goal", title),
        assumption("Target date", targetDateIso.slice(0, 10)),
        assumption("Assumed return", `${assumedReturnPct}% p.a.`, assumedReturnPct !== 0),
      ],
      ["Assumes a constant contribution; real life may vary month to month."],
    ),
  ];

  if (assumedReturnPct > 0) {
    scenarios.push(
      buildScenario(
        "with_return",
        "If invested at the assumed return",
        `Investing at ${assumedReturnPct}% p.a. lowers the required monthly amount.`,
        [
          moneyMetric(
            "requiredMonthlyWithReturn",
            required,
            "FE-GOAL-CONTRIB-1",
          ),
          moneyMetric(
            "projectedValue",
            futureValue(current, required, months, assumedReturnPct),
            "FE-WAIT-PROJECTION-1",
          ),
        ],
        [assumption("Return", `${assumedReturnPct}% p.a.`, true)],
        ["Market returns are not guaranteed and can be negative."],
      ),
    );
  }

  return assemble(ctx, "goal_contribution", `How much should I save for ${title}?`, scenarios, warnings);
}

export function expenseChange(
  ctx: BuildContext,
  params: ScenarioParamsMap["expense_change"],
): DecisionResult {
  const { label, currentMonthly, newMonthly, durationMonths } = params;
  const surplus = ctx.summary.availableCashFlow;
  const income = ctx.summary.monthlyIncome;
  const deltaMonthly = newMonthly - currentMonthly;
  const deltaTotal = deltaMonthly * durationMonths;
  const newSurplus = surplus - deltaMonthly;
  const newSavingsRate = income > 0 ? (newSurplus / income) * 100 : null;

  const warnings: DecisionResult["warnings"] = [];
  if (newSurplus < 0) {
    warnings.push(
      warning(
        "critical",
        `This change pushes your monthly cash flow negative by ${formatRupees(-newSurplus)}.`,
      ),
    );
  }

  const scenario = buildScenario(
    "expense_change",
    `Effect of ${label}`,
    deltaMonthly === 0
      ? "No change to monthly cash flow."
      : deltaMonthly > 0
        ? `Adds ${formatRupees(deltaMonthly)} per month to expenses.`
        : `Frees up ${formatRupees(-deltaMonthly)} per month.`,
    [
      moneyMetric("currentMonthly", currentMonthly, "FE-EXPENSE-CHANGE-1"),
      moneyMetric("newMonthly", newMonthly, "FE-EXPENSE-CHANGE-1"),
      moneyMetric("monthlyDelta", deltaMonthly, "FE-EXPENSE-CHANGE-1"),
      moneyMetric("totalDelta", deltaTotal, "FE-EXPENSE-CHANGE-1"),
      moneyMetric("currentSurplus", surplus, "FE-CASHFLOW-1"),
      moneyMetric("newSurplus", newSurplus, "FE-CASHFLOW-1"),
      ...(newSavingsRate != null
        ? [pctMetric("newSavingsRatePct", newSavingsRate, "FE-SAVINGS-RATE-1")]
        : []),
    ],
    [
      assumption("Duration", `${durationMonths} months`),
      assumption("Everything else held constant", "income and other expenses", true),
    ],
  );

  return assemble(
    ctx,
    "expense_change",
    `What happens if I change ${label}?`,
    [scenario],
    warnings,
  );
}

export type { BuildOptions };
export type { WarningSeverity };
export type { FinancialSnapshot };

export const BUILDERS = {
  affordability,
  cash_vs_loan: cashVsLoan,
  buy_now_vs_wait: buyNowVsWait,
  goal_contribution: goalContribution,
  expense_change: expenseChange,
} as const;
