import type { Frequency } from "@afi/shared-types";
import { roundPaise, type Paise } from "@afi/shared-types";

/**
 * Exact conversion factors to a monthly figure.
 * daily  = 365.25 / 12 = 30.4375
 * weekly = 52 / 12     = 13 / 3
 */
export const MONTHLY_FACTORS: Record<Frequency, number> = {
  daily: 365.25 / 12,
  weekly: 52 / 12,
  monthly: 1,
  annual: 1 / 12,
  one_time: 0,
};

export function isRecurring(frequency: Frequency): boolean {
  return frequency !== "one_time";
}

export function toMonthly(amount: Paise, frequency: Frequency): Paise {
  return roundPaise(amount * MONTHLY_FACTORS[frequency]);
}

export function normaliseAll(
  items: ReadonlyArray<{ amount: Paise; frequency: Frequency }>,
): Paise {
  return items.reduce((sum, item) => sum + toMonthly(item.amount, item.frequency), 0);
}
