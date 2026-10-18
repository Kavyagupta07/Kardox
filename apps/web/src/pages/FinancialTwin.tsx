import { Link } from "react-router-dom";
import type { FinancialTwinResponse } from "@afi/shared-types";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { cn, formatDate, formatINR } from "../lib/format";
import { Badge, Button, Card, CardHeader, Progress, SkeletonCard, Alert } from "../components/ui";
import { IconCheck, IconInfo, IconRefresh, IconTwin } from "../components/icons";

function KeyValue({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-2 last:border-0">
      <span className="text-sm text-ink-400">{label}</span>
      <span className="tnum shrink-0 text-sm text-ink-100">{value}</span>
    </div>
  );
}

function Section({
  title,
  count,
  children,
  emptyText,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
  emptyText: string;
}) {
  return (
    <Card>
      <CardHeader title={title} subtitle={`${count} record${count === 1 ? "" : "s"}`} />
      <div className="px-5 py-3 sm:px-6">
        {count === 0 ? <p className="py-3 text-sm text-ink-500">{emptyText}</p> : children}
      </div>
    </Card>
  );
}

export default function FinancialTwin() {
  const state = useAsync(() => api.profile.get(), []);
  const data: FinancialTwinResponse | null = state.data;

  if (state.loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid gap-4 lg:grid-cols-2">
          <SkeletonCard /> <SkeletonCard />
        </div>
      </div>
    );
  }

  if (state.error || !data) {
    return <Alert tone="danger" title="Couldn't load your financial twin">{state.error?.message}</Alert>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-100">Financial Twin</h1>
          <p className="mt-1 text-sm text-ink-400">
            A time-stamped snapshot of your finances. Every value has a source and a date.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={state.reload}>
            <IconRefresh className="h-4 w-4" /> Refresh
          </Button>
          <Link to="/onboarding"><Button size="sm">Update data</Button></Link>
        </div>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/12 text-brand-300">
              <IconTwin className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink-100">Snapshot v{data.dataVersion}</p>
              <p className="text-xs text-ink-500">Captured {formatDate(data.createdAt)}</p>
            </div>
          </div>
          <div className="min-w-[200px] flex-1 sm:flex-none">
            <div className="flex items-center justify-between text-xs text-ink-400">
              <span>Completeness</span>
              <span className="tnum font-medium text-ink-200">{Math.round(data.completeness * 100)}%</span>
            </div>
            <Progress value={data.completeness} className="mt-2" />
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Income" count={data.income.length} emptyText="No income sources recorded.">
          {data.income.map((i) => (
            <KeyValue key={i.id} label={`${i.label} · ${i.frequency}${i.variability !== "fixed" ? ` · ${i.variability}` : ""}`} value={formatINR(i.amount)} />
          ))}
        </Section>

        <Section title="Expenses" count={data.expenses.length} emptyText="No expenses recorded.">
          {data.expenses.map((e) => (
            <KeyValue key={e.id} label={`${e.label} · ${e.category}${e.essential ? " · essential" : ""}`} value={`${formatINR(e.amount)} / ${e.frequency === "one_time" ? "one-off" : e.frequency}`} />
          ))}
        </Section>

        <Section title="Accounts & cash" count={data.accounts.length} emptyText="No accounts recorded.">
          {data.accounts.map((a) => (
            <KeyValue key={a.id} label={`${a.label} · ${a.type}`} value={formatINR(a.balance)} />
          ))}
        </Section>

        <Section title="Liabilities" count={data.liabilities.length} emptyText="No debts recorded.">
          {data.liabilities.map((l) => (
            <KeyValue
              key={l.id}
              label={`${l.label} · ${l.annualRatePct}% p.a.${l.remainingMonths ? ` · ${l.remainingMonths} mo left` : ""}`}
              value={l.emi != null ? `${formatINR(l.emi)}/mo` : formatINR(l.balance)}
            />
          ))}
        </Section>

        <Section title="Assets" count={data.assets.length} emptyText="No assets recorded.">
          {data.assets.map((a) => (
            <KeyValue key={a.id} label={`${a.label} · ${a.liquidity.replace("_", " ")}`} value={formatINR(a.estimatedValue)} />
          ))}
        </Section>

        <Section title="Investments" count={data.investments.length} emptyText="No investments recorded (optional).">
          {data.investments.map((i) => {
            const gain = i.currentValue - i.investedValue;
            return (
              <KeyValue
                key={i.id}
                label={`${i.instrument} · ${i.assetClass}`}
                value={
                  <span>
                    {formatINR(i.currentValue)}{" "}
                    <span className={cn("text-xs", gain >= 0 ? "text-brand-300" : "text-rose-300")}>
                      ({gain >= 0 ? "+" : "−"}{formatINR(Math.abs(gain))})
                    </span>
                  </span>
                }
              />
            );
          })}
        </Section>

        <Section title="Insurance" count={data.insurance.length} emptyText="No policies recorded (optional).">
          {data.insurance.map((p) => (
            <KeyValue
              key={p.id}
              label={`${p.type.replace("_", " ")}${p.sumInsured ? ` · cover ${formatINR(p.sumInsured)}` : ""}`}
              value={`${formatINR(p.premium)} / ${p.frequency === "one_time" ? "one-off" : p.frequency}`}
            />
          ))}
        </Section>

        <Section title="Goals" count={data.goals.length} emptyText="No goals recorded.">
          {data.goals.map((g) => (
            <KeyValue key={g.id} label={`${g.title} · by ${formatDate(g.targetDate)}`} value={`${formatINR(g.currentSaved)} / ${formatINR(g.targetAmount)}`} />
          ))}
        </Section>
      </div>

      <Card>
        <CardHeader
          icon={<IconInfo className="h-4 w-4" />}
          title="Why each field matters"
          subtitle="Missing fields don't block you — they just make some answers less precise."
        />
        <ul className="divide-y divide-line">
          {data.fields.map((f) => (
            <li key={f.field} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
              <span
                className={cn(
                  "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full",
                  f.present ? "bg-brand-500/15 text-brand-300" : "bg-surface-2 text-ink-500",
                )}
              >
                {f.present ? <IconCheck className="h-3 w-3" /> : <span className="text-[10px]">–</span>}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-ink-100">{f.field}</p>
                  {f.affects.map((a) => (
                    <Badge key={a}>{a}</Badge>
                  ))}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-400">{f.why}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
