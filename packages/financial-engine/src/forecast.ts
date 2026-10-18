import { roundPaise, type Paise } from "@afi/shared-types";

/**
 * Months required to save up to a price given a positive monthly surplus.
 * Returns null when there is no positive surplus (target unreachable by saving).
 * Never divides by zero.
 */
export function monthsToAfford(
  price: Paise,
  currentSavings: Paise,
  monthlySurplus: Paise,
): number | null {
  if (price <= currentSavings) return 0;
  if (monthlySurplus <= 0) return null;
  return Math.ceil((price - currentSavings) / monthlySurplus);
}

/** Linear projection of savings over a fixed number of months. Explicit projection only. */
export function projectSavings(
  current: Paise,
  monthlySurplus: Paise,
  months: number,
): Paise {
  return roundPaise(current + monthlySurplus * months);
}

/**
 * Required monthly contribution to reach a goal.
 * When annualReturnPct is 0 this is a simple linear split.
 * When a return is assumed we use the sinking-fund (future value of annuity) formula:
 *   FV = PV*(1+r)^n + PMT * (((1+r)^n - 1) / r)
 */
export function requiredMonthlyContribution(
  target: Paise,
  current: Paise,
  months: number,
  annualReturnPct = 0,
): Paise {
  if (months <= 0) throw new Error("months must be > 0");
  const gap = target - current;
  if (gap <= 0) return 0;
  if (annualReturnPct === 0) return roundPaise(gap / months);

  const r = annualReturnPct / 100 / 12;
  const pow = Math.pow(1 + r, months);
  const futureValueOfCurrent = current * pow;
  const remaining = target - futureValueOfCurrent;
  if (remaining <= 0) return 0;
  const annuityFactor = (pow - 1) / r;
  return roundPaise(remaining / annuityFactor);
}

/** Future value of a series of monthly contributions plus an initial amount. */
export function futureValue(
  current: Paise,
  monthly: Paise,
  months: number,
  annualReturnPct = 0,
): Paise {
  if (annualReturnPct === 0) return projectSavings(current, monthly, months);
  const r = annualReturnPct / 100 / 12;
  const pow = Math.pow(1 + r, months);
  return roundPaise(current * pow + monthly * ((pow - 1) / r));
}
