import type { DecisionResult, Metric, Scenario } from "@afi/shared-types";
import { View } from "react-native";
import { ComparisonBars, type Slice } from "@/components/charts";
import { Alert, Badge, Card, Divider, T } from "@/components/ui";
import { formatINR, formatMonths, formatPct } from "@/lib/format";

const NICE: Record<string, string> = {
  cashAfterPurchase: "Cash after purchase",
  purchasePrice: "Purchase price",
  liquidFunds: "Liquid funds",
  monthlySurplus: "Monthly surplus",
  emergencyBufferAfterMonths: "Emergency buffer after",
  upfrontCost: "Up-front cost",
  downPayment: "Down payment",
  fees: "Fees",
  principal: "Loan principal",
  emi: "Monthly EMI",
  totalInterest: "Total interest",
  totalCost: "Total cost",
  cashRetained: "Cash retained",
  monthlyOutflow: "Monthly outflow",
  monthlySurplusAfterEmi: "Surplus after EMI",
  price: "Price",
  projectedSavings: "Projected savings",
  monthsToAfford: "Months to afford",
  targetAmount: "Target amount",
  currentSaved: "Already saved",
  requiredMonthly: "Required / month",
  requiredMonthlyWithReturn: "Required / month (with return)",
  monthlyShortfall: "Monthly shortfall",
  months: "Timeline",
  projectedValue: "Projected value",
  currentMonthly: "Current monthly spend",
  newMonthly: "New monthly spend",
  monthlyDelta: "Monthly change",
  totalDelta: "Total change",
  currentSurplus: "Current surplus",
  newSurplus: "New surplus",
  newSavingsRatePct: "New savings rate",
};

const pretty = (k: string) => NICE[k] ?? k.replace(/([A-Z])/g, " $1").replace(/^./, (ch) => ch.toUpperCase());

export function formatMetric(m: Metric): string {
  if (m.unit === "months") return formatMonths(m.value);
  if (m.unit === "percent") return formatPct(m.value);
  return formatINR(m.value);
}

function ScenarioCard({ scenario, index }: { scenario: Scenario; index: number }) {
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <T weight="semi" size={15}>{String.fromCharCode(65 + index)} · {scenario.title.replace(/^[A-Z] · /, "")}</T>
        <T dim size={12}>{scenario.summary}</T>
      </View>
      <View>
        {Object.entries(scenario.metrics).map(([k, m], i) => (
          <View key={k}>
            {i > 0 ? <Divider /> : null}
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, gap: 12 }}>
              <T dim size={13} style={{ flex: 1 }}>{pretty(k)}</T>
              <T weight="semi" size={13}>{formatMetric(m)}</T>
            </View>
          </View>
        ))}
      </View>
      {scenario.assumptions.length > 0 && (
        <View style={{ gap: 4 }}>
          <T size={11} weight="semi" faint>ASSUMPTIONS</T>
          {scenario.assumptions.map((a) => (
            <T key={a.label} size={12} dim>• {a.label}: {a.value}{a.derived ? " (derived)" : ""}</T>
          ))}
        </View>
      )}
      {scenario.limitations.map((l) => (
        <T key={l} size={12} faint>ⓘ {l}</T>
      ))}
    </Card>
  );
}

export function ScenarioView({ result }: { result: DecisionResult }) {
  let comparison: Slice[] = [];
  const keys = new Set(result.scenarios.flatMap((s) => Object.keys(s.metrics)));
  for (const k of keys) {
    const present = result.scenarios.filter((s) => s.metrics[k]?.unit === "currency");
    if (present.length >= 2 && present.length === result.scenarios.length) {
      comparison = result.scenarios.map((s) => ({ name: s.title.replace(/^[A-Z] · /, ""), value: s.metrics[k]!.value }));
      break;
    }
  }
  const q = result.dataQuality.completeness;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Badge tone="brand">{result.scenarios.length} scenario{result.scenarios.length > 1 ? "s" : ""}</Badge>
        <Badge tone={q === "high" ? "positive" : q === "medium" ? "warning" : "danger"}>Data quality: {q}</Badge>
        <Badge>Formula v{result.formulaVersion}</Badge>
      </View>
      {result.warnings.map((w) => (
        <Alert key={w.message} tone={w.severity === "critical" ? "danger" : w.severity === "warning" ? "warning" : "info"}>{w.message}</Alert>
      ))}
      {comparison.length > 1 && (
        <Card style={{ gap: 10 }}>
          <T weight="semi">At a glance</T>
          <ComparisonBars data={comparison} format={(v) => formatINR(v)} />
        </Card>
      )}
      {result.scenarios.map((s, i) => (
        <ScenarioCard key={s.id} scenario={s} index={i} />
      ))}
      {result.dataQuality.warnings.length > 0 && (
        <Card style={{ gap: 6 }}>
          <T weight="semi">What could change this answer</T>
          {result.dataQuality.warnings.map((w) => (
            <T key={w} size={13} dim>• {w}</T>
          ))}
        </Card>
      )}
    </View>
  );
}
