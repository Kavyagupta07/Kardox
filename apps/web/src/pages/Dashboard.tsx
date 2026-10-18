import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { cn, formatDate, formatINR, formatMonths, formatPct } from "../lib/format";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Progress, SkeletonCard } from "../components/ui";
import { DonutChart, Legend, type Slice, CHART_COLORS } from "../components/charts";
import {
  IconAlert,
  IconArrowRight,
  IconInfo,
  IconSparkles,
  IconTrendUp,
  IconTwin,
} from "../components/icons";

function monthlyAmount(amount: number, frequency: string): number {
  switch (frequency) {
    case "annual": return amount / 12;
    case "weekly": return (amount * 52) / 12;
    case "daily": return (amount * 365.25) / 12;
    case "one_time": return 0;
    default: return amount;
  }
}

export default function Dashboard() {
  const state = useAsync(async () => {
    const [dashboard, profile] = await Promise.all([api.dashboard.get(), api.profile.get()]);
    return { dashboard, profile };
  }, []);

  if (state.loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} lines={1} />)}
        </div>
      </div>
    );
  }

  if (state.error || !state.data) {
    return <Alert tone="danger" title="Couldn't load your dashboard">{state.error?.message ?? "Unknown error"}</Alert>;
  }

  const { dashboard, profile } = state.data;
  const m = dashboard.metrics;

  const categoryMap = new Map<string, number>();
  for (const e of profile.expenses) {
    categoryMap.set(e.category, (categoryMap.get(e.category) ?? 0) + monthlyAmount(e.amount, e.frequency));
  }
  const spending: Slice[] = Array.from(categoryMap.entries())
    .map(([name, value]) => ({ name, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  const bufferTone = m.emergencyBufferMonths == null ? "default" : m.emergencyBufferMonths >= 3 ? "positive" : "negative";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-100">Overview</h1>
          <p className="mt-1 text-sm text-ink-400">Your financial position, as of {formatDate(m.asOf)}.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/app/ask"><Button variant="secondary"><IconSparkles className="h-4 w-4" /> Ask AI</Button></Link>
          <Link to="/app/analyse"><Button>Analyse a decision <IconArrowRight className="h-4 w-4" /></Button></Link>
        </div>
      </div>

      {dashboard.completeness < 0.5 && (
        <Alert tone="info" title="Your profile is only partly complete">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Add a few more details to unlock accurate savings-rate and goal answers.</span>
            <Link to="/onboarding"><Button size="sm" variant="secondary">Continue setup</Button></Link>
          </div>
        </Alert>
      )}

      {dashboard.warnings.map((w) => (
        <Alert key={w} tone="warning">{w}</Alert>
      ))}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatBig label="Estimated net worth" value={formatINR(m.netWorth)} hint={`${formatINR(m.totalAssets)} assets · ${formatINR(m.totalLiabilities)} debt`} to="/app/twin" />
        <StatBig label="Monthly income" value={formatINR(m.monthlyIncome)} hint={m.monthlyIncomeIsEstimate ? "Includes irregular income (estimate)" : "Fixed sources"} />
        <StatBig
          label="Available cash flow"
          value={formatINR(m.availableCashFlow)}
          tone={m.availableCashFlow >= 0 ? "positive" : "negative"}
          hint={`After ${formatINR(m.monthlyExpenses)} expenses${m.monthlyDebtPayments ? ` & ${formatINR(m.monthlyDebtPayments)} EMIs` : ""}`}
        />
        <StatBig
          label="Savings rate"
          value={formatPct(m.savingsRatePct, { decimals: 0 })}
          tone={m.savingsRatePct != null && m.savingsRatePct >= 15 ? "positive" : m.savingsRatePct != null && m.savingsRatePct < 0 ? "negative" : "default"}
          hint={m.savingsRatePct == null ? "Add income to compute" : "Of monthly income"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            icon={<IconInfo className="h-4 w-4" />}
            title="Spending by category"
            subtitle="Normalised to a monthly view"
            action={<Link to="/app/transactions" className="text-xs font-medium text-brand-300 hover:text-brand-200">Transactions</Link>}
          />
          <div className="grid gap-6 p-5 sm:grid-cols-[220px_1fr] sm:p-6">
            <DonutChart data={spending} centerLabel="per month" centerValue={formatINR(m.monthlyExpenses)} />
            <div className="self-center">
              {spending.length > 0 ? <Legend data={spending} /> : <p className="text-sm text-ink-500">No expenses recorded yet.</p>}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<IconAlert className="h-4 w-4" />} title="Signals" subtitle="A few things worth noticing" />
          <div className="space-y-3 p-5">
            {dashboard.insights.length === 0 && <p className="text-sm text-ink-500">Nothing stands out. Add more data for richer signals.</p>}
            {dashboard.insights.map((insight) => (
              <div key={insight.id} className="rounded-xl border border-line bg-canvas/40 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      insight.tone === "positive" && "bg-brand-400",
                      insight.tone === "attention" && "bg-amber-400",
                      insight.tone === "neutral" && "bg-sky-400",
                    )}
                  />
                  <p className="text-sm font-medium text-ink-100">{insight.title}</p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-400">{insight.detail}</p>
              </div>
            ))}
            <div className="rounded-xl border border-line bg-canvas/40 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-ink-500">Emergency buffer</p>
              <p className={cn("tnum mt-1 text-lg font-semibold", bufferTone === "positive" ? "text-brand-300" : bufferTone === "negative" ? "text-amber-300" : "text-ink-100")}>
                {formatMonths(m.emergencyBufferMonths)}
              </p>
              <p className="mt-0.5 text-xs text-ink-500">of essential expenses in liquid funds</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            icon={<IconTwin className="h-4 w-4" />}
            title="Goals"
            subtitle={`${profile.goals.length} active`}
            action={<Link to="/app/goals" className="text-xs font-medium text-brand-300 hover:text-brand-200">Manage</Link>}
          />
          <div className="space-y-4 p-5">
            {dashboard.goals.length === 0 ? (
              <EmptyState title="No goals yet" description="Set a target and date to see a monthly plan." action={<Link to="/app/goals"><Button size="sm">Add a goal</Button></Link>} />
            ) : (
              dashboard.goals.slice(0, 4).map((goal) => {
                const pct = goal.targetAmount > 0 ? goal.currentSaved / goal.targetAmount : 0;
                return (
                  <div key={goal.id}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate text-ink-200">{goal.title}</span>
                      <span className="tnum text-ink-400">{formatINR(goal.currentSaved)} / {formatINR(goal.targetAmount)}</span>
                    </div>
                    <Progress value={pct} className="mt-2" tone={pct >= 1 ? "brand" : "brand"} />
                    <div className="mt-1.5 flex items-center justify-between text-xs text-ink-500">
                      <span>Target {formatDate(goal.targetDate)}</span>
                      <Badge tone={goal.priority === "high" ? "warning" : "neutral"}>{goal.priority}</Badge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={<IconTrendUp className="h-4 w-4" />}
            title="Recent transactions"
            subtitle="Manually recorded"
            action={<Link to="/app/transactions" className="text-xs font-medium text-brand-300 hover:text-brand-200">View all</Link>}
          />
          <div className="p-2">
            {dashboard.recentTransactions.length === 0 ? (
              <p className="p-4 text-sm text-ink-500">No transactions yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {dashboard.recentTransactions.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="h-8 w-1 rounded-full" style={{ background: CHART_COLORS[Math.abs(t.description.length) % CHART_COLORS.length] }} />
                      <div className="min-w-0">
                        <p className="truncate text-sm text-ink-100">{t.description}</p>
                        <p className="text-xs text-ink-500">{t.category} · {formatDate(t.date)}</p>
                      </div>
                    </div>
                    <span className="tnum shrink-0 text-sm font-medium text-ink-200">{formatINR(t.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function StatBig({
  label,
  value,
  hint,
  tone = "default",
  to,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "positive" | "negative";
  to?: string;
}) {
  const inner = (
    <div className="card-pad h-full transition hover:border-brand-500/25">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-400">{label}</p>
      <p className={cn("tnum mt-2 text-2xl font-semibold tracking-tight", tone === "positive" ? "text-brand-300" : tone === "negative" ? "text-rose-300" : "text-ink-100")}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}
