import { useState } from "react";
import type { DecisionResult, ScenarioType } from "@afi/shared-types";
import { api, ApiClientError } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../state/toast";
import { cn, toPaise } from "../lib/format";
import { Alert, Button, Card, CardHeader, Field, Input, MoneyInput, Select, Spinner } from "../components/ui";
import { ScenarioView } from "../components/ScenarioView";
import {
  IconArrowRight,
  IconScale,
  IconSparkles,
  IconTarget,
  IconTwin,
  IconTransactions,
  IconTrendUp,
} from "../components/icons";

interface ScenarioMeta {
  type: ScenarioType;
  title: string;
  blurb: string;
  icon: typeof IconScale;
}

const SCENARIOS: ScenarioMeta[] = [
  { type: "affordability", title: "Can I afford this?", blurb: "Check cash affordability and the impact on your buffer.", icon: IconTrendUp },
  { type: "cash_vs_loan", title: "Cash vs loan", blurb: "Compare paying in full against financing.", icon: IconScale },
  { type: "buy_now_vs_wait", title: "Buy now vs wait", blurb: "See projected savings if you delay.", icon: IconTwin },
  { type: "goal_contribution", title: "Goal plan", blurb: "Work out the monthly saving a goal needs.", icon: IconTarget },
  { type: "expense_change", title: "Expense change", blurb: "Model the effect of a new or removed expense.", icon: IconTransactions },
];

export default function Analyse() {
  const { push } = useToast();
  const profile = useAsync(() => api.profile.get(), []);
  const [type, setType] = useState<ScenarioType>("affordability");
  const [result, setResult] = useState<DecisionResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = SCENARIOS.find((s) => s.type === type)!;

  const run = async (params: Record<string, unknown>) => {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.decisions.create({ type, params });
      setResult(res);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "validation_error") {
        setError("Please fill in the required fields with valid values.");
      } else {
        setError(err instanceof ApiClientError ? err.message : "Something went wrong.");
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink-100">Analyse a decision</h1>
        <p className="mt-1 text-sm text-ink-400">
          Every result is reproducible from the inputs and a versioned formula. Change an assumption and recalculate.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.type}
              onClick={() => { setType(s.type); setResult(null); setError(null); }}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition",
                type === s.type ? "border-brand-500/40 bg-brand-500/8" : "border-line bg-surface/60 hover:bg-surface-2",
              )}
            >
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", type === s.type ? "bg-brand-500/15 text-brand-300" : "bg-surface-2 text-ink-400")}>
                <s.icon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink-100">{s.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">{s.blurb}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader icon={<meta.icon className="h-4 w-4" />} title={meta.title} subtitle={meta.blurb} />
            <div className="p-5 sm:p-6">
              {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
              {type === "affordability" && <AffordabilityForm loading={running} onSubmit={run} />}
              {type === "cash_vs_loan" && <CashVsLoanForm loading={running} onSubmit={run} />}
              {type === "buy_now_vs_wait" && <BuyVsWaitForm loading={running} onSubmit={run} />}
              {type === "goal_contribution" && (
                <GoalForm
                  goals={profile.data?.goals ?? []}
                  loading={running}
                  onSubmit={run}
                />
              )}
              {type === "expense_change" && <ExpenseForm loading={running} onSubmit={run} />}
            </div>
          </Card>

          {running && (
            <Card className="grid place-items-center py-16">
              <Spinner className="h-6 w-6 text-brand-400" />
              <p className="mt-3 text-sm text-ink-400">Running the numbers…</p>
            </Card>
          )}

          {!running && result && (
            <div className="animate-fade-up">
              <div className="mb-3 flex items-center gap-2">
                <IconSparkles className="h-4 w-4 text-brand-300" />
                <h2 className="text-sm font-semibold text-ink-100">Result</h2>
              </div>
              <ScenarioView result={result} />
              <p className="mt-4 text-xs text-ink-500">
                Saved to your History. This analysis used your financial twin and does not execute anything.
              </p>
            </div>
          )}

          {!running && !result && (
            <Card className="grid place-items-center py-16 text-center">
              <div>
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface-2 text-ink-400">
                  <IconArrowRight className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm text-ink-400">Fill in the details and run an analysis.</p>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Submit({ loading, label = "Run analysis" }: { loading: boolean; label?: string }) {
  return (
    <Button type="submit" loading={loading} className="w-full sm:w-auto">
      {label} <IconArrowRight className="h-4 w-4" />
    </Button>
  );
}

function AffordabilityForm({ loading, onSubmit }: { loading: boolean; onSubmit: (p: Record<string, unknown>) => void }) {
  const [label, setLabel] = useState("a car");
  const [price, setPrice] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => { e.preventDefault(); onSubmit({ purchaseLabel: label || "this purchase", purchasePrice: toPaise(price) }); }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What are you considering?"><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="a car" /></Field>
        <Field label="Price"><MoneyInput value={price} onChange={setPrice} /></Field>
      </div>
      <Submit loading={loading} />
    </form>
  );
}

function CashVsLoanForm({ loading, onSubmit }: { loading: boolean; onSubmit: (p: Record<string, unknown>) => void }) {
  const [label, setLabel] = useState("a car");
  const [price, setPrice] = useState("");
  const [down, setDown] = useState("");
  const [rate, setRate] = useState("11");
  const [tenure, setTenure] = useState("48");
  const [fees, setFees] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          purchaseLabel: label || "this purchase",
          price: toPaise(price),
          downPayment: down ? toPaise(down) : 0,
          annualRatePct: Number(rate),
          tenureMonths: Number(tenure),
          fees: fees ? toPaise(fees) : 0,
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What are you buying?"><Input value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
        <Field label="Price"><MoneyInput value={price} onChange={setPrice} /></Field>
        <Field label="Down payment" hint="Optional"><MoneyInput value={down} onChange={setDown} /></Field>
        <Field label="Up-front fees" hint="Processing, insurance, etc."><MoneyInput value={fees} onChange={setFees} /></Field>
        <Field label="Interest rate (% p.a.)"><Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
        <Field label="Tenure (months)"><Input inputMode="numeric" value={tenure} onChange={(e) => setTenure(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
      </div>
      <Submit loading={loading} label="Compare cash vs loan" />
    </form>
  );
}

function BuyVsWaitForm({ loading, onSubmit }: { loading: boolean; onSubmit: (p: Record<string, unknown>) => void }) {
  const [label, setLabel] = useState("a laptop");
  const [price, setPrice] = useState("");
  const [wait, setWait] = useState("6");
  const [ret, setRet] = useState("0");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ purchaseLabel: label || "this purchase", price: toPaise(price), waitMonths: Number(wait), assumedReturnPct: Number(ret) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What are you buying?"><Input value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
        <Field label="Price"><MoneyInput value={price} onChange={setPrice} /></Field>
        <Field label="Wait period (months)"><Input inputMode="numeric" value={wait} onChange={(e) => setWait(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
        <Field label="Assumed return while waiting (% p.a.)" hint="Use 0 for a plain savings projection.">
          <Input inputMode="decimal" value={ret} onChange={(e) => setRet(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
      </div>
      <Submit loading={loading} label="Compare now vs waiting" />
    </form>
  );
}

function GoalForm({ goals, loading, onSubmit }: { goals: Array<{ id: string; title: string }>; loading: boolean; onSubmit: (p: Record<string, unknown>) => void }) {
  const [goalId, setGoalId] = useState(goals[0]?.id ?? "");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [ret, setRet] = useState("0");
  const useExisting = goals.length > 0 && goalId !== "custom";
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (useExisting) onSubmit({ goalId, assumedReturnPct: Number(ret) });
        else onSubmit({ title: "this goal", targetAmount: toPaise(target), targetDate: date, assumedReturnPct: Number(ret) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {goals.length > 0 && (
          <Field label="Goal" className="sm:col-span-2">
            <Select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              {goals.map((g) => <option key={g.id} value={g.id} className="bg-surface">{g.title}</option>)}
              <option value="custom" className="bg-surface">Custom goal…</option>
            </Select>
          </Field>
        )}
        {!useExisting && (
          <>
            <Field label="Target amount"><MoneyInput value={target} onChange={setTarget} /></Field>
            <Field label="Target date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </>
        )}
        <Field label="Assumed return (% p.a.)" hint="Leave at 0 for a plain savings plan.">
          <Input inputMode="decimal" value={ret} onChange={(e) => setRet(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
      </div>
      <Submit loading={loading} label="Build the plan" />
    </form>
  );
}

function ExpenseForm({ loading, onSubmit }: { loading: boolean; onSubmit: (p: Record<string, unknown>) => void }) {
  const [label, setLabel] = useState("a subscription");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [duration, setDuration] = useState("12");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ label: label || "this change", currentMonthly: current ? toPaise(current) : 0, newMonthly: toPaise(next), durationMonths: Number(duration) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What's changing?" className="sm:col-span-2"><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="a new subscription" /></Field>
        <Field label="Current monthly spend"><MoneyInput value={current} onChange={setCurrent} /></Field>
        <Field label="New monthly spend"><MoneyInput value={next} onChange={setNext} /></Field>
        <Field label="For how many months?"><Input inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
      </div>
      <Submit loading={loading} label="Model the change" />
    </form>
  );
}
