import { roundPaise, type Paise } from "@afi/shared-types";

const MAX_MONTHS = 12 * 60;

export interface LoanInput {
  principal: Paise;
  annualRatePct: number;
  months: number;
}

export interface LoanResult {
  /** Monthly instalment in paise (rounded to the nearest paise). */
  emi: Paise;
  totalPayment: Paise;
  totalInterest: Paise;
}

export function emi(principal: Paise, annualRatePct: number, months: number): Paise {
  if (principal <= 0) return 0;
  if (months <= 0) throw new Error("months must be > 0");
  if (months > MAX_MONTHS) throw new Error("months exceeds supported maximum");
  if (annualRatePct < 0) throw new Error("annualRatePct must be >= 0");

  const r = annualRatePct / 100 / 12;
  if (r === 0) return roundPaise(principal / months);
  const pow = Math.pow(1 + r, months);
  return roundPaise((principal * r * pow) / (pow - 1));
}

export function loanCost({ principal, annualRatePct, months }: LoanInput): LoanResult {
  const instalment = emi(principal, annualRatePct, months);
  const totalPayment = roundPaise(instalment * months);
  return {
    emi: instalment,
    totalPayment,
    totalInterest: roundPaise(totalPayment - principal),
  };
}

export interface AmortizationRow {
  month: number;
  openingBalance: Paise;
  principalPaid: Paise;
  interestPaid: Paise;
  closingBalance: Paise;
}

/**
 * Deterministic amortisation schedule. The final row absorbs rounding so the
 * schedule always closes to exactly zero.
 */
export function amortization({
  principal,
  annualRatePct,
  months,
}: LoanInput): AmortizationRow[] {
  const r = annualRatePct / 100 / 12;
  const instalment = emi(principal, annualRatePct, months);
  const rows: AmortizationRow[] = [];
  let balance = principal;

  for (let m = 1; m <= months; m += 1) {
    const interest = roundPaise(balance * r);
    let principalPaid = Math.min(roundPaise(instalment - interest), balance);
    if (m === months) principalPaid = balance;
    const closing = Math.max(0, balance - principalPaid);
    rows.push({
      month: m,
      openingBalance: roundPaise(balance),
      principalPaid,
      interestPaid: interest,
      closingBalance: closing,
    });
    balance = closing;
  }

  return rows;
}
