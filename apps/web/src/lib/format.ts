import type { Paise } from "@afi/shared-types";

const PAISE = 100;

export function toPaise(rupees: number | string): Paise {
  const value = typeof rupees === "string" ? Number(rupees.replace(/[^0-9.\-]/g, "")) : rupees;
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * PAISE);
}

export function toRupees(paise: Paise): number {
  return paise / PAISE;
}

export function formatINR(paise: Paise, options: { decimals?: boolean; sign?: boolean } = {}): string {
  const { decimals = false, sign = false } = options;
  const rupees = paise / PAISE;
  const abs = Math.abs(rupees);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
  const prefix = sign && rupees > 0 ? "+" : rupees < 0 ? "−" : "";
  return `${prefix}₹${formatted}`;
}

/** Compact Indian notation, e.g. ₹1.2L, ₹3.4Cr. */
export function formatCompactINR(paise: Paise): string {
  const rupees = paise / PAISE;
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? "−" : "";
  const scale = (value: number) => value.toFixed(value >= 10 ? 0 : 1).replace(/\.0$/, "");
  if (abs >= 1_00_00_000) return `${sign}₹${scale(abs / 1_00_00_000)}Cr`;
  if (abs >= 1_00_000) return `${sign}₹${scale(abs / 1_00_000)}L`;
  if (abs >= 1_000) return `${sign}₹${scale(abs / 1_000)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function formatPct(value: number | null, options: { decimals?: number } = {}): string {
  if (value == null) return "—";
  const decimals = options.decimals ?? 1;
  return `${value.toFixed(decimals)}%`;
}

export function formatMonths(value: number | null): string {
  if (value == null) return "—";
  if (value < 1) return "<1 month";
  return `${value.toFixed(value % 1 === 0 ? 0 : 1)} months`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
