import type {
  Assumption,
  DataQualityReport,
  EvidenceItem,
  FinancialSnapshot,
  Metric,
  Scenario,
  WarningSeverity,
} from "@afi/shared-types";
import { computeCompleteness, computeSummary, type FinancialSummary } from "@afi/financial-engine";

export interface BuildOptions {
  decisionId: string;
  now: Date;
}

export interface BuildContext {
  snapshot: FinancialSnapshot;
  summary: FinancialSummary;
  dataQuality: DataQualityReport;
  options: BuildOptions;
}

export function createContext(snapshot: FinancialSnapshot, options: BuildOptions): BuildContext {
  const completeness = computeCompleteness(snapshot);
  const summary = computeSummary(snapshot);
  const score = completeness.completeness;
  const level = score >= 0.7 ? "high" : score >= 0.4 ? "medium" : "low";
  const warnings = completeness.missing.map(
    (section) => `No ${section} recorded yet — results may be incomplete.`,
  );
  return {
    snapshot,
    summary,
    dataQuality: { completeness: level, score, warnings },
    options,
  };
}

export function metric(
  name: string,
  value: number,
  formulaId: string,
  unit: Metric["unit"] = "currency",
): Metric {
  return { name, value: Math.round(value), currency: "INR", formulaId, unit };
}

export function moneyMetric(
  name: string,
  value: number,
  formulaId: string,
): Metric {
  return metric(name, value, formulaId, "currency");
}

export function monthsMetric(name: string, value: number, formulaId: string): Metric {
  return metric(name, Math.round(value * 10) / 10, formulaId, "months");
}

export function pctMetric(name: string, value: number, formulaId: string): Metric {
  return metric(name, Math.round(value * 10) / 10, formulaId, "percent");
}

export function assumption(label: string, value: string, derived = false): Assumption {
  return { label, value, derived };
}

export function evidence(label: string, source: string, asOf: string): EvidenceItem {
  return { label, source, asOf };
}

export function warning(
  severity: WarningSeverity,
  message: string,
): { severity: WarningSeverity; message: string } {
  return { severity, message };
}

export function buildScenario(
  id: string,
  title: string,
  summary: string,
  metrics: Metric[],
  assumptions: Assumption[] = [],
  limitations: string[] = [],
): Scenario {
  const metricMap: Record<string, Metric> = {};
  for (const m of metrics) metricMap[m.name] = m;
  return { id, title, summary, assumptions, metrics: metricMap, limitations };
}

export function formatRupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

/** Whole months between two dates, clamped to a minimum of 1. */
export function monthsBetween(from: Date, to: Date): number {
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  return Math.max(1, months);
}
