import type { DecisionResult, Metric, Scenario } from "@afi/shared-types";
import { cn, formatINR, formatMonths, formatPct } from "../lib/format";
import { Badge, Card, CardHeader } from "./ui";
import { ComparisonBars, type Slice } from "./charts";
import { IconAlert, IconInfo, IconScale } from "./icons";

const NICE_NAMES: Record<string, string> = {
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

function prettyMetricName(key: string): string {
  return NICE_NAMES[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

function formatMetric(metric: Metric): string {
  if (metric.unit === "months") return formatMonths(metric.value);
  if (metric.unit === "percent") return formatPct(metric.value);
  return formatINR(metric.value);
}

function MetricRow({ metricKey, metric }: { metricKey: string; metric: Metric }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-2 last:border-0">
      <span className="text-sm text-ink-400">{prettyMetricName(metricKey)}</span>
      <span className="tnum shrink-0 text-sm font-medium text-ink-100">{formatMetric(metric)}</span>
    </div>
  );
}

function ScenarioCard({
  scenario,
  index,
  highlight = false,
}: {
  scenario: Scenario;
  index: number;
  highlight?: boolean;
}) {
  const entries = Object.entries(scenario.metrics);
  return (
    <Card className={cn("overflow-hidden", highlight && "ring-1 ring-brand-500/30")}>
      <CardHeader
        icon={<span className="text-xs font-semibold">{String.fromCharCode(65 + index)}</span>}
        title={scenario.title}
        subtitle={scenario.summary}
      />
      <div className="px-5 py-4 sm:px-6">
        <div>
          {entries.map(([key, metric]) => (
            <MetricRow key={key} metricKey={key} metric={metric} />
          ))}
        </div>

        {scenario.assumptions.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Assumptions</p>
            <ul className="space-y-1">
              {scenario.assumptions.map((a) => (
                <li key={a.label} className="flex items-start gap-2 text-xs text-ink-400">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-ink-500" />
                  <span>
                    {a.label}: <span className="text-ink-300">{a.value}</span>
                    {a.derived && <span className="ml-1 text-ink-500">(derived)</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {scenario.limitations.length > 0 && (
          <div className="mt-4 rounded-lg border border-line bg-canvas/40 px-3 py-2">
            <ul className="space-y-1">
              {scenario.limitations.map((l) => (
                <li key={l} className="flex items-start gap-2 text-xs text-ink-500">
                  <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

export function ScenarioView({ result }: { result: DecisionResult }) {
  // Compare any currency metric that appears in more than one scenario.
  const allKeys = new Set(result.scenarios.flatMap((s) => Object.keys(s.metrics)));
  let comparison: Slice[] = [];
  for (const key of allKeys) {
    const present = result.scenarios.filter((s) => s.metrics[key]?.unit === "currency");
    if (present.length >= 2 && present.length === result.scenarios.length) {
      comparison = result.scenarios.map((s) => ({
        name: s.title.replace(/^[A-Z] · /, ""),
        value: s.metrics[key]!.value,
      }));
      break;
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="brand">
          <IconScale className="h-3.5 w-3.5" /> {result.scenarios.length} scenario
          {result.scenarios.length > 1 ? "s" : ""}
        </Badge>
        <Badge
          tone={
            result.dataQuality.completeness === "high"
              ? "brand"
              : result.dataQuality.completeness === "medium"
                ? "warning"
                : "danger"
          }
        >
          Data quality: {result.dataQuality.completeness}
        </Badge>
        <Badge>Formula v{result.formulaVersion}</Badge>
      </div>

      {result.warnings.length > 0 && (
        <div className="space-y-2">
          {result.warnings.map((w) => (
            <div
              key={w.message}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
                w.severity === "critical" && "border-rose-500/30 bg-rose-500/10 text-rose-100",
                w.severity === "warning" && "border-amber-500/30 bg-amber-500/10 text-amber-100",
                w.severity === "info" && "border-sky-500/30 bg-sky-500/10 text-sky-100",
              )}
            >
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {comparison.length > 1 && (
        <Card className="p-5 sm:p-6">
          <p className="mb-3 text-sm font-semibold text-ink-100">At a glance</p>
          <ComparisonBars data={comparison} />
        </Card>
      )}

      <div className={cn("grid gap-4", result.scenarios.length > 1 ? "lg:grid-cols-2" : "grid-cols-1")}>
        {result.scenarios.map((scenario, index) => (
          <ScenarioCard key={scenario.id} scenario={scenario} index={index} highlight={index === 1 && result.scenarios.length > 1} />
        ))}
      </div>

      {result.dataQuality.warnings.length > 0 && (
        <Card className="p-5 sm:p-6">
          <p className="mb-2 text-sm font-semibold text-ink-100">What could change this answer</p>
          <ul className="space-y-1.5">
            {result.dataQuality.warnings.map((w) => (
              <li key={w} className="flex items-start gap-2 text-sm text-ink-400">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ink-500" />
                {w}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
