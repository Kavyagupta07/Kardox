import type { Paise } from "@afi/shared-types";

export function toPaise(rupees: number | string): Paise {
  const value = typeof rupees === "string" ? Number(rupees.replace(/[^0-9.\-]/g, "")) : rupees;
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

function group(n: number, decimals: boolean): string {
  const fixed = n.toFixed(decimals ? 2 : 0);
  const [int, frac] = fixed.split(".");
  const last3 = int!.slice(-3);
  const rest = int!.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3 : last3;
  return frac ? `${grouped}.${frac}` : grouped;
}

export function formatINR(paise: Paise, o: { decimals?: boolean; sign?: boolean } = {}): string {
  const r = paise / 100;
  const prefix = o.sign && r > 0 ? "+" : r < 0 ? "−" : "";
  return `${prefix}₹${group(Math.abs(r), !!o.decimals)}`;
}

export function formatCompactINR(paise: Paise): string {
  const r = paise / 100;
  const a = Math.abs(r);
  const s = r < 0 ? "−" : "";
  const sc = (v: number) => v.toFixed(v >= 10 ? 0 : 1).replace(/\.0$/, "");
  if (a >= 1e7) return `${s}₹${sc(a / 1e7)}Cr`;
  if (a >= 1e5) return `${s}₹${sc(a / 1e5)}L`;
  if (a >= 1e3) return `${s}₹${sc(a / 1e3)}k`;
  return `${s}₹${Math.round(a)}`;
}

export const formatPct = (v: number | null, d = 1) => (v == null ? "—" : `${v.toFixed(d)}%`);

export function formatMonths(v: number | null): string {
  if (v == null) return "—";
  if (v < 1) return "<1 month";
  return `${v.toFixed(v % 1 === 0 ? 0 : 1)} months`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function monthLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return `${["January","February","March","April","May","June","July","August","September","October","November","December"][d.getMonth()]} ${d.getFullYear()}`;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "K";
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function monthlyAmount(amount: number, frequency: string): number {
  switch (frequency) {
    case "annual": return amount / 12;
    case "weekly": return (amount * 52) / 12;
    case "daily": return (amount * 365.25) / 12;
    case "one_time": return 0;
    default: return amount;
  }
}
