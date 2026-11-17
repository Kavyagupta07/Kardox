import type { Paise } from "@afi/shared-types";

/** Throws unless `value` is a safe integer. Money must never be fractional. */
export function assertPaise(value: number, label: string): Paise {
  if (!Number.isSafeInteger(value)) throw new TypeError(`${label} must be an integer number of paise`);
  return value;
}

export function sumPaise(values: readonly Paise[]): Paise {
  let total = 0;
  for (const v of values) total += assertPaise(v, "amount");
  return assertPaise(total, "sum");
}

/** Floor division for integers, correct for negatives too. */
export function floorDiv(a: number, b: number): number {
  if (b <= 0 || !Number.isInteger(b)) throw new RangeError("Divisor must be a positive integer");
  return Math.floor(a / b);
}

/** Rule PE-ROUND-1: round down to whole rupees so we never overstate what is safe to spend. */
export function roundDownToRupee(paise: Paise): Paise {
  return paise - (((paise % 100) + 100) % 100);
}

/**
 * Split `total` into `parts` integer shares that sum exactly to `total`.
 * The first (total mod parts) shares get one extra paisa.
 */
export function splitEvenly(total: Paise, parts: number): Paise[] {
  assertPaise(total, "total");
  if (!Number.isInteger(parts) || parts <= 0) throw new RangeError("parts must be a positive integer");
  const base = floorDiv(total, parts);
  const remainder = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}

/** "₹1,23,456" — Indian digit grouping, whole rupees, for engine-generated explanation text. */
export function formatRupees(paise: Paise): string {
  const negative = paise < 0;
  const rupees = Math.floor(Math.abs(paise) / 100);
  const digits = String(rupees);
  let grouped: string;
  if (digits.length <= 3) grouped = digits;
  else {
    const last3 = digits.slice(-3);
    const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    grouped = `${rest},${last3}`;
  }
  return `${negative ? "-" : ""}₹${grouped}`;
}
