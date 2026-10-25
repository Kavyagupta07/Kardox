import type { DecisionResult } from "@afi/shared-types";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ScenarioView } from "@/components/ScenarioView";
import { Alert, BackBar, Button, Chip, ChipRow, Field, MoneyField, Screen, T } from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { toPaise } from "@/lib/format";
import { TYPE_LABEL } from "@/lib/scenarios";
import { useAsync } from "@/lib/useAsync";

type V = Record<string, string>;
interface Def {
  blurb: string;
  fields: Array<{ key: string; label: string; kind: "text" | "money" | "number"; hint?: string }>;
  initial: V;
  build: (v: V, goalId?: string) => Record<string, unknown>;
}

const DEFS: Record<string, Def> = {
  affordability: {
    blurb: "Check cash affordability and the impact on your emergency buffer.",
    fields: [
      { key: "label", label: "What are you considering?", kind: "text" },
      { key: "price", label: "Price", kind: "money" },
    ],
    initial: { label: "a phone", price: "" },
    build: (v) => ({ purchaseLabel: v.label || "this purchase", purchasePrice: toPaise(v.price!) }),
  },
  cash_vs_loan: {
    blurb: "Compare paying in full against financing.",
    fields: [
      { key: "label", label: "What are you buying?", kind: "text" },
      { key: "price", label: "Price", kind: "money" },
      { key: "down", label: "Down payment", kind: "money", hint: "Optional" },
      { key: "fees", label: "Up-front fees", kind: "money", hint: "Processing, insurance, etc." },
      { key: "rate", label: "Interest rate (% p.a.)", kind: "number" },
      { key: "tenure", label: "Tenure (months)", kind: "number" },
    ],
    initial: { label: "a car", price: "", down: "", fees: "", rate: "11", tenure: "48" },
    build: (v) => ({ purchaseLabel: v.label || "this purchase", price: toPaise(v.price!), downPayment: v.down ? toPaise(v.down) : 0, annualRatePct: Number(v.rate), tenureMonths: Number(v.tenure), fees: v.fees ? toPaise(v.fees) : 0 }),
  },
  buy_now_vs_wait: {
    blurb: "See projected savings if you delay the purchase.",
    fields: [
      { key: "label", label: "What are you buying?", kind: "text" },
      { key: "price", label: "Price", kind: "money" },
      { key: "wait", label: "Wait period (months)", kind: "number" },
      { key: "ret", label: "Assumed return while waiting (% p.a.)", kind: "number", hint: "Use 0 for a plain savings projection." },
    ],
    initial: { label: "a laptop", price: "", wait: "6", ret: "0" },
    build: (v) => ({ purchaseLabel: v.label || "this purchase", price: toPaise(v.price!), waitMonths: Number(v.wait), assumedReturnPct: Number(v.ret) }),
  },
  goal_contribution: {
    blurb: "Work out the monthly saving a goal needs.",
    fields: [
      { key: "target", label: "Target amount", kind: "money" },
      { key: "date", label: "Target date (YYYY-MM-DD)", kind: "text" },
      { key: "ret", label: "Assumed return (% p.a.)", kind: "number", hint: "Leave at 0 for a plain savings plan." },
    ],
    initial: { target: "", date: "", ret: "0" },
    build: (v, goalId) =>
      goalId ? { goalId, assumedReturnPct: Number(v.ret) } : { title: "this goal", targetAmount: toPaise(v.target!), targetDate: v.date, assumedReturnPct: Number(v.ret) },
  },
  expense_change: {
    blurb: "Model the effect of a new or removed expense.",
    fields: [
      { key: "label", label: "What's changing?", kind: "text" },
      { key: "current", label: "Current monthly spend", kind: "money" },
      { key: "next", label: "New monthly spend", kind: "money" },
      { key: "duration", label: "For how many months?", kind: "number" },
    ],
    initial: { label: "a subscription", current: "", next: "", duration: "12" },
    build: (v) => ({ label: v.label || "this change", currentMonthly: v.current ? toPaise(v.current) : 0, newMonthly: toPaise(v.next!), durationMonths: Number(v.duration) }),
  },
};

export default function Scenario() {
  const { type = "affordability" } = useLocalSearchParams<{ type?: string }>();
  const def = DEFS[type] ?? DEFS.affordability!;
  const [values, setValues] = useState<V>(def.initial);
  const [goalId, setGoalId] = useState<string | undefined>();
  const [result, setResult] = useState<DecisionResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profile = useAsync(() => api.profile.get(), []);

  const goals = type === "goal_contribution" ? profile.data?.goals ?? [] : [];
  const useExisting = goals.length > 0 && goalId !== "custom";
  const activeGoal = useExisting ? goalId ?? goals[0]?.id : undefined;

  const run = async () => {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api.decisions.create({ type, params: def.build(values, activeGoal) }));
    } catch (e) {
      setError(e instanceof ApiClientError && e.code === "validation_error" ? "Please fill in the required fields with valid values." : e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title={TYPE_LABEL[type] ?? "Analysis"} /></View>
      <T dim>{def.blurb}</T>
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {goals.length > 0 && (
        <View style={{ gap: 6 }}>
          <T size={12} weight="medium" dim>Goal</T>
          <ChipRow>
            {goals.map((g) => <Chip key={g.id} label={g.title} active={activeGoal === g.id} onPress={() => setGoalId(g.id)} />)}
            <Chip label="Custom goal" active={!useExisting} onPress={() => setGoalId("custom")} />
          </ChipRow>
        </View>
      )}

      {def.fields
        .filter((f) => !(useExisting && (f.key === "target" || f.key === "date")))
        .map((f) =>
          f.kind === "money" ? (
            <MoneyField key={f.key} label={f.label} hint={f.hint} value={values[f.key] ?? ""} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />
          ) : (
            <Field
              key={f.key}
              label={f.label}
              hint={f.hint}
              value={values[f.key] ?? ""}
              keyboardType={f.kind === "number" ? "decimal-pad" : "default"}
              autoCapitalize="none"
              onChangeText={(t) => setValues((s) => ({ ...s, [f.key]: f.kind === "number" ? t.replace(/[^0-9.]/g, "") : t }))}
            />
          ),
        )}

      <Button label="Run analysis" trailingIcon="arrow-forward" loading={running} onPress={run} />

      {result && (
        <View style={{ gap: 8 }}>
          <T serif size={22}>Result</T>
          <ScenarioView result={result} />
          <T size={12} faint>Saved to your History. This analysis uses your financial twin and never moves money.</T>
        </View>
      )}
    </Screen>
  );
}
