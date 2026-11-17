/**
 * Calendar helpers over YYYY-MM-DD strings. No Date.now(), no time zones:
 * the caller decides what "today" is, which keeps the engine deterministic.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(value: string): { y: number; m: number; d: number } {
  const match = ISO.exec(value.slice(0, 10));
  if (!match) throw new RangeError(`Expected YYYY-MM-DD, got "${value}"`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new RangeError(`Invalid calendar date "${value}"`);
  return { y, m, d };
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatIsoDate(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** The plan period is the calendar month containing `today`. */
export function monthPeriod(today: string): { start: string; end: string; daysRemaining: number; daysInPeriod: number } {
  const { y, m, d } = parseIsoDate(today);
  const dim = daysInMonth(y, m);
  return {
    start: formatIsoDate(y, m, 1),
    end: formatIsoDate(y, m, dim),
    daysRemaining: dim - d + 1,
    daysInPeriod: dim,
  };
}

/** Lexicographic compare works for zero-padded ISO dates. */
export function dateOnly(value: string): string {
  return value.slice(0, 10);
}
