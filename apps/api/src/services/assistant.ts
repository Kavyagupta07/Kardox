import type { ChatResponse, ScenarioType } from "@afi/shared-types";
import { computeSummary } from "@afi/financial-engine";
import { runScenario } from "@afi/scenario-engine";
import { buildSnapshot } from "./profile.js";
import type { Store } from "../store/store.js";

const UNITS: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  lac: 100_000,
  crore: 10_000_000,
  crores: 10_000_000,
  cr: 10_000_000,
};

/** Extracts the most plausible money amount (in paise) from free text. */
export function parseAmount(text: string): number | null {
  const cleaned = text.toLowerCase().replace(/,/g, "");
  const pattern = /(₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|crores?|cr)?/g;
  const candidates: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cleaned)) !== null) {
    const [, currency, numberRaw, unit] = match;
    const value = Number(numberRaw);
    if (!Number.isFinite(value)) continue;
    const multiplier = unit ? (UNITS[unit] ?? 1) : 1;
    const rupees = value * multiplier;
    const explicit = Boolean(currency) || Boolean(unit);
    // Plain small integers (like "2 months") are only money when a currency
    // symbol or unit was present.
    if (!explicit && rupees < 500) continue;
    candidates.push(Math.round(rupees * 100));
  }
  if (candidates.length === 0) return null;
  return Math.max(...candidates);
}

function parseRate(text: string): number | null {
  const match = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:p\.?a\.?|per annum|interest|annual)?/i);
  return match ? Number(match[1]) : null;
}

function parseTenureMonths(text: string): number | null {
  const match = text.match(/(\d+)\s*(month|months|mo|year|years|yr|yrs)/i);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  return unit.startsWith("y") ? value * 12 : value;
}

function parseLabel(text: string): string {
  const match = text.match(/(?:buy|afford|for|purchase|get)\s+(?:an?\s+)?([a-z][a-z0-9\s]{2,30})/i);
  if (!match) return "this purchase";
  return match[1]!.trim().replace(/\s+/g, " ");
}

export function classifyIntent(text: string): ScenarioType | "profile_query" | "general" | "unsupported" {
  const t = text.toLowerCase();
  if (/\b(afford|affordability)\b|can i buy|should i buy/.test(t)) return "affordability";
  if (/\b(loan|emi|instal?lment|finance|financing)\b/.test(t)) return "cash_vs_loan";
  if (/\b(wait|delay|postpone|later)\b/.test(t)) return "buy_now_vs_wait";
  if (/\b(save|saving|goal|target|by next|by this)\b/.test(t)) return "goal_contribution";
  if (/\b(subscription|cut|reduce|spending|spend|expense)\b/.test(t)) return "expense_change";
  if (/\b(net worth|summary|how am i|my finances|overview|balance)\b/.test(t)) return "profile_query";
  if (t.trim().length === 0) return "unsupported";
  return "general";
}

export function respond(store: Store, userId: string, message: string): ChatResponse {
  const intent = classifyIntent(message);
  const snapshot = buildSnapshot(store, userId);
  const amount = parseAmount(message);

  const base: Omit<ChatResponse, "intent" | "reply" | "decision" | "missingInputs"> = { isDemo: true };

  if (intent === "profile_query") {
    const summary = computeSummary(snapshot);
    const rupees = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
    return {
      ...base,
      intent,
      decision: null,
      missingInputs: [],
      reply: [
        `Here is your current position from the data you have entered:`,
        `• Net worth: ${rupees(summary.netWorth)}`,
        `• Monthly income: ${rupees(summary.monthlyIncome)}${summary.monthlyIncomeIsEstimate ? " (estimate — some income is irregular)" : ""}`,
        `• Monthly surplus: ${rupees(summary.availableCashFlow)}`,
        summary.emergencyBufferMonths != null
          ? `• Emergency buffer: about ${summary.emergencyBufferMonths} months of essentials`
          : `• Emergency buffer: not enough data yet`,
      ].join("\n"),
    };
  }

  if (intent === "general" || intent === "unsupported") {
    return {
      ...base,
      intent,
      decision: null,
      missingInputs: [],
      reply:
        "I can run deterministic calculations for a few decisions: affordability, cash vs loan, buy now vs wait, goal contributions, and expense changes. Tell me something like \"Can I afford a ₹1,00,000 laptop?\" or \"Should I take a loan of ₹5,00,000 at 11% for 48 months?\". I never move money and I always show you the assumptions.",
    };
  }

  // Decision intents
  let params: Record<string, unknown> | null = null;
  const missing: string[] = [];

  if (intent === "affordability") {
    if (amount == null) missing.push("the purchase price");
    else params = { purchaseLabel: parseLabel(message), purchasePrice: amount };
  } else if (intent === "cash_vs_loan") {
    const rate = parseRate(message);
    const tenure = parseTenureMonths(message);
    if (amount == null) missing.push("the price or loan amount");
    if (rate == null) missing.push("the interest rate (e.g. 11% p.a.)");
    if (tenure == null) missing.push("the tenure (e.g. 48 months)");
    if (amount != null && rate != null && tenure != null) {
      params = {
        purchaseLabel: parseLabel(message),
        price: amount,
        downPayment: 0,
        annualRatePct: rate,
        tenureMonths: tenure,
        fees: 0,
      };
    }
  } else if (intent === "buy_now_vs_wait") {
    const tenure = parseTenureMonths(message) ?? 6;
    if (amount == null) missing.push("the price");
    else params = { purchaseLabel: parseLabel(message), price: amount, waitMonths: tenure, assumedReturnPct: 0 };
  } else if (intent === "goal_contribution") {
    const goals = snapshot.goals;
    const matched = goals.find((g) => message.toLowerCase().includes(g.title.toLowerCase()));
    const goal = matched ?? goals[0];
    if (goal) {
      params = { goalId: goal.id, assumedReturnPct: 0 };
    } else if (amount != null) {
      missing.push("the target date (e.g. by December 2027)");
    } else {
      missing.push("which goal, or the target amount and date");
    }
  } else if (intent === "expense_change") {
    if (amount == null) missing.push("the monthly amount of the expense");
    else params = { label: parseLabel(message), currentMonthly: 0, newMonthly: amount, durationMonths: 12 };
  }

  if (!params) {
    return {
      ...base,
      intent,
      decision: null,
      missingInputs: missing,
      reply: `I can run that, but I need a little more detail: ${missing.join(", ")}. I will not guess a rate or amount.`,
    };
  }

  const result = runScenario({
    snapshot,
    type: intent,
    params,
    question: message,
    options: { decisionId: "", now: new Date() },
  });

  const lead = result.scenarios
    .map((s) => `${s.title}: ${s.summary}`)
    .join("\n");

  const warn = result.warnings.length
    ? "\n\n⚠ " + result.warnings.map((w) => w.message).join(" ")
    : "";

  return {
    ...base,
    intent,
    decision: result,
    missingInputs: [],
    reply: `${lead}${warn}\n\nThese figures come from your saved profile and the assumptions shown. Nothing was executed or sent anywhere.`,
  };
}
