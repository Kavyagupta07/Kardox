import type { PlanSimulationResponse, PlanTodayResponse, TransactionTag } from "@afi/shared-types";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Alert, BackBar, Badge, Button, Card, Chip, ChipRow, Divider, ErrorState, MoneyField, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, formatINR, localDate, toPaise } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { useTheme } from "@/theme";

const fmtSigned = (paise: number) => (paise === 0 ? "₹0" : `${paise > 0 ? "+" : "−"}${formatINR(Math.abs(paise))}`);

export default function PlanScreen() {
  const params = useLocalSearchParams<{ simulate?: string }>();
  const state = useAsync(() => api.plan.today(localDate()), []);

  return (
    <Screen onRefresh={state.reload} refreshing={state.loading && !!state.data}>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Today's plan" /></View>
      {state.loading && !state.data ? (
        <View style={{ gap: 12 }}><Skeleton height={120} /><Skeleton height={160} /><Skeleton height={200} /></View>
      ) : state.error || !state.data ? (
        <ErrorState error={state.error ?? new Error("Could not load your plan.")} onRetry={state.reload} />
      ) : (
        <PlanBody data={state.data} reload={state.reload} simulateFirst={params.simulate === "1"} />
      )}
    </Screen>
  );
}

function PlanBody({ data, reload, simulateFirst }: { data: PlanTodayResponse; reload: () => void; simulateFirst: boolean }) {
  const { c } = useTheme();
  const { plan, change } = data;
  const t = plan.trace;
  const statusTone = plan.status === "over" ? "danger" : plan.status === "tight" ? "warning" : "positive";
  const statusLabel = plan.status === "over" ? "Over" : plan.status === "tight" ? "Tight" : "On track";

  const simulator = <Simulator />;

  return (
    <>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T dim size={12}>{formatDate(plan.date)}</T>
          <Badge tone={statusTone}>{statusLabel}</Badge>
        </View>
        <Row label="Today's limit" value={formatINR(plan.dailyLimitMinor)} strong />
        <Row label="Spent today" value={formatINR(plan.spentTodayMinor)} />
        <Row label={plan.leftTodayMinor < 0 ? "Over by" : "Left today"} value={formatINR(Math.abs(plan.leftTodayMinor))} color={plan.leftTodayMinor < 0 ? c.danger : c.positive} />
        {plan.tomorrowLimitMinor != null && <Row label="Tomorrow's limit if you stop now" value={formatINR(plan.tomorrowLimitMinor)} />}
        <Row label="Left for the rest of the month" value={formatINR(plan.remainingPoolMinor)} />
      </Card>

      {simulateFirst && simulator}

      <T weight="semi">Why did my limit change?</T>
      <Card style={{ gap: 10 }}>
        {!change ? (
          <T dim size={13}>This is your first plan. Come back tomorrow to see what moved it.</T>
        ) : change.reasons.length === 0 ? (
          <T dim size={13}>Nothing changed since {formatDate(change.fromDate)}. Your limit is still {formatINR(change.toLimitMinor)}.</T>
        ) : (
          <>
            <T size={13}>
              {formatINR(change.fromLimitMinor)} on {formatDate(change.fromDate)} → {formatINR(change.toLimitMinor)} today ({fmtSigned(change.deltaMinor)})
            </T>
            <Divider />
            {change.reasons.map((r) => (
              <View key={r.key} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                <T size={13} style={{ flex: 1 }}>{r.text}</T>
                <T size={13} weight="semi" color={r.effectOnLimitMinor < 0 ? c.danger : r.effectOnLimitMinor > 0 ? c.positive : c.textDim}>
                  {fmtSigned(r.effectOnLimitMinor)}
                </T>
              </View>
            ))}
          </>
        )}
      </Card>

      <T weight="semi">How we calculated it</T>
      <Card style={{ gap: 10 }}>
        <T size={12} dim>Every number comes from fixed arithmetic on your data. No AI produces these numbers.</T>
        {t.steps.map((s) => (
          <View key={s.key} style={{ gap: 2 }}>
            <Row label={s.label} value={s.unit === "paise" ? formatINR(s.value) : String(s.value)} strong={s.key === "dailyLimit"} />
            <T size={11} faint>{s.expression}</T>
          </View>
        ))}
      </Card>

      <T weight="semi">What went in</T>
      <Card style={{ gap: 8 }}>
        {t.inputs.map((i) => (
          <Row key={i.key} label={i.label} value={i.unit === "paise" ? formatINR(i.value) : String(i.value)} />
        ))}
      </Card>

      {t.rulesApplied.length > 0 && (
        <>
          <T weight="semi">Rules applied</T>
          <Card style={{ gap: 10 }}>
            {t.rulesApplied.map((r) => (
              <View key={r.id} style={{ gap: 2 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T size={12} weight="semi">{r.id}</T>
                  {r.effectMinor !== 0 && <T size={12} dim>{formatINR(r.effectMinor)}</T>}
                </View>
                <T size={12} dim>{r.description}</T>
              </View>
            ))}
          </Card>
        </>
      )}

      <T weight="semi">Assumptions</T>
      <Card style={{ gap: 6 }}>
        {t.assumptions.map((a) => <T key={a} size={12} dim>• {a}</T>)}
        <T size={11} faint>{t.formulaId} · engine {t.engineVersion}</T>
      </Card>

      <SavingsTarget current={data.settings.savingsTargetMinor} onSaved={reload} />
      {!simulateFirst && simulator}
    </>
  );
}

function Row({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <T size={13} dim={!strong} style={{ flex: 1 }}>{label}</T>
      <T size={strong ? 16 : 13} weight="semi" color={color}>{value}</T>
    </View>
  );
}

function SavingsTarget({ current, onSaved }: { current: number; onSaved: () => void }) {
  const [value, setValue] = useState(current ? String(current / 100) : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.plan.updateSettings({ savingsTargetMinor: toPaise(value || "0") });
      setMsg({ ok: true, text: "Savings target updated." });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 10 }}>
      <T weight="semi">Monthly savings target</T>
      <T size={12} dim>Set aside before your daily limit is worked out. One-off spending is taken from the part you haven't saved yet.</T>
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert> : null}
      <MoneyField value={value} onChange={setValue} placeholder="e.g. 10000" />
      <Button label="Save target" variant="secondary" loading={busy} onPress={save} />
    </Card>
  );
}

function Simulator() {
  const { c } = useTheme();
  const [amount, setAmount] = useState("");
  const [tag, setTag] = useState<TransactionTag | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlanSimulationResponse | null>(null);

  const run = async () => {
    const paise = toPaise(amount);
    if (paise <= 0) return setError("Enter an amount.");
    setBusy(true);
    setError(null);
    try {
      setResult(await api.plan.simulate({ amountMinor: paise, tag, date: localDate() }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run the check.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <T weight="semi">Can I afford it today?</T>
      <T size={12} dim>Runs your plan with this purchase added. Nothing is saved.</T>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <MoneyField value={amount} onChange={(v) => { setAmount(v); setResult(null); }} placeholder="Price in ₹" />
      <ChipRow>
        <Chip label="Everyday" active={tag === null} onPress={() => { setTag(null); setResult(null); }} />
        <Chip label="One-off" active={tag === "other"} onPress={() => { setTag("other"); setResult(null); }} />
      </ChipRow>
      <Button label="Check" loading={busy} onPress={run} />
      {result && (
        <View style={{ gap: 8, backgroundColor: c.surface2, borderRadius: 12, padding: 12 }}>
          <T weight="semi" color={result.affordableToday ? c.positive : result.affordableThisPeriod ? c.warning : c.danger}>
            {result.affordableToday
              ? "Yes, it fits in today's limit."
              : result.affordableThisPeriod
                ? "Not within today's limit, but the month can absorb it."
                : "No. It is more than what is left for this month."}
          </T>
          <Row label="Left today after" value={`${result.after.leftTodayMinor < 0 ? "−" : ""}${formatINR(Math.abs(result.after.leftTodayMinor))}`} />
          {result.after.tomorrowLimitMinor != null && (
            <Row
              label="Tomorrow's limit"
              value={`${formatINR(result.before.tomorrowLimitMinor ?? 0)} → ${formatINR(result.after.tomorrowLimitMinor)}`}
            />
          )}
          <Row label="Left for the month after" value={`${result.after.remainingPoolMinor < 0 ? "−" : ""}${formatINR(Math.abs(result.after.remainingPoolMinor))}`} />
          {tag && <T size={11} faint>One-offs come out of unsaved savings first: savings set aside {formatINR(result.before.savingsMinor)} → {formatINR(result.after.savingsMinor)}.</T>}
        </View>
      )}
    </Card>
  );
}
