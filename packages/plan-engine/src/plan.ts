import {
  PLAN_ENGINE_VERSION,
  type DailyPlan,
  type PlanInput,
  type PlanStatus,
  type PlanTrace,
  type PlanTransaction,
  type TraceRule,
} from "@afi/shared-types";
import { dateOnly, monthPeriod, parseIsoDate } from "./dates.js";
import { assertPaise, floorDiv, formatRupees, roundDownToRupee, sumPaise } from "./money.js";

/** Debits in these categories move money between the user's own pots and are not spending. */
export const SAVINGS_CATEGORY = "savings";
export const TRANSFER_CATEGORY = "transfer";

export const PLAN_FORMULA =
  "dailyLimit = roundDownToRupee( max(0, income - commitments - savings - exceptions - spentBeforeToday) / daysRemaining )";

export const PLAN_RULES = {
  "PE-INC-1": "Income is the larger of planned monthly income and credits actually received this month.",
  "PE-COMMIT-1":
    "A debit in a category you have budgeted as a commitment pays that commitment first; only the amount above the budget counts as spending.",
  "PE-SAV-1": "Savings is the larger of your monthly target and what you have already moved to savings this month.",
  "PE-EXC-1":
    "Exception-tagged spending (emergency, trip, medical, social, other) is taken first from the part of your savings target you have not saved yet; only the excess reduces the pool.",
  "PE-DAY-1":
    "Everyday spending today does not change today's limit; it reduces what is left today. Tomorrow's limit absorbs it.",
  "PE-ROUND-1": "The daily limit is rounded down to whole rupees so we never overstate what is safe to spend.",
} as const;

const norm = (s: string) => s.trim().toLowerCase();

type Bucket = PlanTrace["evidence"][number]["bucket"];

interface Classified {
  credits: number;
  savedSoFar: number;
  exceptions: number;
  spentBeforeToday: number;
  spentToday: number;
  coveredByCommitments: number;
  evidence: PlanTrace["evidence"];
  counted: number;
}

function classify(input: PlanInput, periodStart: string): Classified {
  const today = input.today;
  const budgets = new Map<string, number>();
  for (const c of input.commitments) {
    assertPaise(c.amountMinor, "commitment");
    const key = norm(c.category);
    budgets.set(key, (budgets.get(key) ?? 0) + Math.max(0, c.amountMinor));
  }

  // Deterministic order regardless of how the caller sorted the list.
  const txns = [...input.transactions].sort((a, b) =>
    a.occurredAt === b.occurredAt ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.occurredAt < b.occurredAt ? -1 : 1,
  );

  const out: Classified = {
    credits: 0,
    savedSoFar: 0,
    exceptions: 0,
    spentBeforeToday: 0,
    spentToday: 0,
    coveredByCommitments: 0,
    evidence: [],
    counted: 0,
  };
  const push = (t: PlanTransaction, bucket: Bucket, countedMinor: number) =>
    out.evidence.push({ transactionId: t.id, bucket, countedMinor });

  for (const t of txns) {
    assertPaise(t.amountMinor, `transaction ${t.id}`);
    if (t.amountMinor <= 0) throw new RangeError(`transaction ${t.id}: amountMinor must be positive; direction carries the sign`);
    const day = dateOnly(t.occurredAt);
    parseIsoDate(day);
    if (day < periodStart || day > today) {
      push(t, "ignored", 0);
      continue;
    }
    out.counted += 1;
    const category = norm(t.category);

    if (t.direction === "credit") {
      if (category === TRANSFER_CATEGORY) push(t, "ignored", 0);
      else {
        out.credits += t.amountMinor;
        push(t, "income", t.amountMinor);
      }
      continue;
    }

    if (category === TRANSFER_CATEGORY) {
      push(t, "ignored", 0);
      continue;
    }
    if (category === SAVINGS_CATEGORY) {
      out.savedSoFar += t.amountMinor;
      push(t, "savings", t.amountMinor);
      continue;
    }
    if (t.tag) {
      out.exceptions += t.amountMinor;
      push(t, "exception", t.amountMinor);
      continue;
    }

    let spend = t.amountMinor;
    const remainingBudget = budgets.get(category);
    if (remainingBudget !== undefined && remainingBudget > 0) {
      const covered = Math.min(remainingBudget, spend);
      budgets.set(category, remainingBudget - covered);
      out.coveredByCommitments += covered;
      spend -= covered;
      push(t, "commitment", covered);
    }
    if (spend > 0) {
      if (day === today) out.spentToday += spend;
      else out.spentBeforeToday += spend;
      push(t, "spend", spend);
    }
  }
  return out;
}

/**
 * PE-DAILY-1. Pure and deterministic: no clock, no I/O, no network, no LLM.
 * Same input always yields the same output (including the trace).
 */
export function computeDailyPlan(input: PlanInput): DailyPlan {
  const today = dateOnly(input.today);
  parseIsoDate(today);
  const plannedIncome = assertPaise(input.plannedIncomeMinor, "plannedIncomeMinor");
  const savingsTarget = assertPaise(input.savingsTargetMinor, "savingsTargetMinor");
  if (plannedIncome < 0 || savingsTarget < 0) throw new RangeError("Income and savings target cannot be negative");

  const period = monthPeriod(today);
  const c = classify({ ...input, today }, period.start);

  const commitments = sumPaise(input.commitments.map((x) => Math.max(0, x.amountMinor)));
  const income = Math.max(plannedIncome, c.credits);
  const savingsBase = Math.max(savingsTarget, c.savedSoFar);
  const unsavedTarget = Math.max(0, savingsTarget - c.savedSoFar);
  const absorbed = Math.min(c.exceptions, unsavedTarget);
  const savings = savingsBase - absorbed;

  const pool = income - commitments - savings - c.exceptions - c.spentBeforeToday;
  const days = period.daysRemaining;
  const rawLimit = pool > 0 ? floorDiv(pool, days) : 0;
  const dailyLimit = roundDownToRupee(rawLimit);
  const leftToday = dailyLimit - c.spentToday;
  const remainingPool = pool - c.spentToday;
  const tomorrowLimit = days > 1 ? roundDownToRupee(remainingPool > 0 ? floorDiv(remainingPool, days - 1) : 0) : null;

  let status: PlanStatus;
  if (pool <= 0 || leftToday < 0) status = "over";
  else if (leftToday * 5 < dailyLimit) status = "tight";
  else status = "on_track";

  const rulesApplied: TraceRule[] = [];
  if (c.credits > plannedIncome) {
    rulesApplied.push({ id: "PE-INC-1", description: PLAN_RULES["PE-INC-1"], effectMinor: c.credits - plannedIncome });
  }
  if (c.coveredByCommitments > 0) {
    rulesApplied.push({ id: "PE-COMMIT-1", description: PLAN_RULES["PE-COMMIT-1"], effectMinor: c.coveredByCommitments });
  }
  if (c.savedSoFar > savingsTarget) {
    rulesApplied.push({ id: "PE-SAV-1", description: PLAN_RULES["PE-SAV-1"], effectMinor: c.savedSoFar - savingsTarget });
  }
  if (c.exceptions > 0) {
    rulesApplied.push({ id: "PE-EXC-1", description: PLAN_RULES["PE-EXC-1"], effectMinor: absorbed });
  }
  if (c.spentToday > 0) {
    rulesApplied.push({ id: "PE-DAY-1", description: PLAN_RULES["PE-DAY-1"], effectMinor: c.spentToday });
  }
  if (rawLimit !== dailyLimit) {
    rulesApplied.push({ id: "PE-ROUND-1", description: PLAN_RULES["PE-ROUND-1"], effectMinor: rawLimit - dailyLimit });
  }

  const assumptions = [
    `The plan period is the calendar month ${period.start} to ${period.end}.`,
    "Commitments are monthly amounts from your profile: essential expenses, loan EMIs and insurance premiums.",
    "Credits count as income unless categorised as Transfer. Debits categorised Transfer are ignored.",
    "Transactions dated after today or before this month are not counted.",
    plannedIncome === 0 && c.credits === 0
      ? "No income is recorded yet, so the plan cannot show a positive limit."
      : `Planned income is ${formatRupees(plannedIncome)} a month.`,
    savingsTarget === 0 ? "No monthly savings target is set." : `Your savings target is ${formatRupees(savingsTarget)} a month.`,
    "Formula and rounding are pending finance-advisor review (open decision D4).",
  ];

  const trace: PlanTrace = {
    formulaId: "PE-DAILY-1",
    engineVersion: PLAN_ENGINE_VERSION,
    formula: PLAN_FORMULA,
    rounding: PLAN_RULES["PE-ROUND-1"],
    inputs: [
      { key: "plannedIncome", label: "Planned monthly income", value: plannedIncome, unit: "paise", source: "profile.income" },
      { key: "creditsReceived", label: "Credits received this month", value: c.credits, unit: "paise", source: "transactions" },
      { key: "commitments", label: "Monthly commitments", value: commitments, unit: "paise", source: "profile.commitments" },
      { key: "savingsTarget", label: "Monthly savings target", value: savingsTarget, unit: "paise", source: "plan.settings" },
      { key: "savedSoFar", label: "Moved to savings this month", value: c.savedSoFar, unit: "paise", source: "transactions" },
      { key: "exceptions", label: "Exception-tagged spending", value: c.exceptions, unit: "paise", source: "transactions" },
      { key: "spentBeforeToday", label: "Spent this month before today", value: c.spentBeforeToday, unit: "paise", source: "transactions" },
      { key: "spentToday", label: "Spent today", value: c.spentToday, unit: "paise", source: "transactions" },
      { key: "daysRemaining", label: "Days left including today", value: days, unit: "days", source: "calendar" },
      { key: "transactionsCounted", label: "Transactions counted", value: c.counted, unit: "count", source: "transactions" },
    ],
    steps: [
      { key: "income", label: "Income used", expression: "max(plannedIncome, creditsReceived)", value: income, unit: "paise" },
      {
        key: "savings",
        label: "Savings set aside",
        expression: "max(savingsTarget, savedSoFar) - min(exceptions, max(0, savingsTarget - savedSoFar))",
        value: savings,
        unit: "paise",
      },
      {
        key: "pool",
        label: "Pool for the rest of the month",
        expression: "income - commitments - savings - exceptions - spentBeforeToday",
        value: pool,
        unit: "paise",
      },
      { key: "rawLimit", label: "Pool per remaining day", expression: "floor(max(0, pool) / daysRemaining)", value: rawLimit, unit: "paise" },
      { key: "dailyLimit", label: "Today's limit", expression: "roundDownToRupee(rawLimit)", value: dailyLimit, unit: "paise" },
      { key: "leftToday", label: "Left today", expression: "dailyLimit - spentToday", value: leftToday, unit: "paise" },
    ],
    rulesApplied,
    assumptions,
    evidence: c.evidence,
  };

  return {
    date: today,
    periodStart: period.start,
    periodEnd: period.end,
    daysRemaining: days,
    dailyLimitMinor: dailyLimit,
    spentTodayMinor: c.spentToday,
    leftTodayMinor: leftToday,
    remainingPoolMinor: remainingPool,
    tomorrowLimitMinor: tomorrowLimit,
    status,
    incomeMinor: income,
    commitmentsMinor: commitments,
    savingsMinor: savings,
    spentBeforeTodayMinor: c.spentBeforeToday,
    exceptionsMinor: c.exceptions,
    trace,
  };
}
