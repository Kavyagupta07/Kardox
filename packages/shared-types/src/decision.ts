import type { Paise } from "./money.js";

export type ScenarioType =
  | "affordability"
  | "cash_vs_loan"
  | "buy_now_vs_wait"
  | "goal_contribution"
  | "expense_change";

export type WarningSeverity = "info" | "warning" | "critical";

export interface DataQualityReport {
  completeness: "high" | "medium" | "low";
  score: number;
  warnings: string[];
}

export interface Assumption {
  label: string;
  value: string;
  derived: boolean;
}

export interface EvidenceItem {
  label: string;
  source: string;
  asOf: string;
}

export interface Metric {
  name: string;
  value: Paise;
  currency: "INR";
  formulaId: string;
  unit?: "currency" | "months" | "percent";
}

export interface Scenario {
  id: string;
  title: string;
  summary: string;
  assumptions: Assumption[];
  metrics: Record<string, Metric>;
  limitations: string[];
}

export interface DecisionResult {
  decisionId: string;
  type: ScenarioType;
  question: string;
  dataSnapshotId: string;
  generatedAt: string;
  formulaVersion: string;
  dataQuality: DataQualityReport;
  scenarios: Scenario[];
  warnings: Array<{ severity: WarningSeverity; message: string }>;
  missingInputs: string[];
}
