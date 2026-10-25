import type { ScenarioType } from "@afi/shared-types";
import type { IconName } from "@/components/ui";

export interface ToolDef {
  type: ScenarioType;
  title: string;
  blurb: string;
  icon: IconName;
  tint: "positive" | "brand" | "warning" | "violet";
}

export const TOOLS: ToolDef[] = [
  { type: "affordability", title: "Can I afford this?", blurb: "Check before you buy", icon: "shield-checkmark-outline", tint: "positive" },
  { type: "expense_change", title: "What happens if…", blurb: "Simulate life scenarios", icon: "git-compare-outline", tint: "brand" },
  { type: "cash_vs_loan", title: "Compare options", blurb: "Cash vs loan, side by side", icon: "swap-horizontal-outline", tint: "warning" },
  { type: "goal_contribution", title: "Improve my finances", blurb: "Get a personalised goal plan", icon: "rocket-outline", tint: "violet" },
];

export const TYPE_LABEL: Record<string, string> = {
  affordability: "Affordability check",
  cash_vs_loan: "Cash vs loan",
  buy_now_vs_wait: "Buy now vs wait",
  goal_contribution: "Goal plan",
  expense_change: "Expense change",
};
