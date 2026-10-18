/**
 * Money is stored and computed as an integer number of minor units (paise).
 * 1 INR = 100 paise. Never persist binary floating point for money.
 */
export type Paise = number;

export const PAISE_PER_RUPEE = 100;

export function toPaise(rupees: number): Paise {
  return Math.round(rupees * PAISE_PER_RUPEE);
}

export function toRupees(paise: Paise): number {
  return paise / PAISE_PER_RUPEE;
}

export function roundPaise(value: number): Paise {
  return Math.round(value);
}
