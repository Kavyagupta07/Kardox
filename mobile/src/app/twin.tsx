import type { DashboardMetrics, FinancialTwinResponse } from "@afi/shared-types";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ScoreRing } from "@/components/charts";
import { Alert, BackBar, Button, Card, Chip, ChipRow, Divider, EmptyState, ErrorState, Progress, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, formatINR, formatMonths, monthlyAmount } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { fonts, useTheme } from "@/theme";
import { Text } from "react-native";

const TABS = ["Overview", "Income", "Assets", "Liabilities"] as const;
type Tab = (typeof TABS)[number];
const nice = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/**
 * On-device estimate of overall financial health. Each component is scored 0-100
 * from the user's own numbers; components with no data are left out of the average.
 */
function healthScores(m: DashboardMetrics, p: FinancialTwinResponse) {
  const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  const totalIncome = p.income.reduce((a, i) => a + monthlyAmount(i.amount, i.frequency), 0);
  const fixedIncome = p.income.filter((i) => i.variability === "fixed").reduce((a, i) => a + monthlyAmount(i.amount, i.frequency), 0);
  const stability = totalIncome > 0 ? clamp((fixedIncome / totalIncome) * 100) : null;
  const debt = m.monthlyIncome > 0 ? clamp(100 - (m.monthlyDebtPayments / m.monthlyIncome) * 200) : null;
  const savings = m.savingsRatePct != null ? clamp((m.savingsRatePct / 20) * 100) : null;
  const hasHealth = p.insurance.some((i) => i.type === "health");
  const hasLife = p.insurance.some((i) => i.type === "term_life");
  const insurance = clamp((hasHealth ? 50 : 0) + (hasLife ? 50 : 0));
  const parts = [stability, debt, savings, insurance].filter((x): x is number => x != null);
  const overall = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;
  return { overall, rows: [["Income Stability", stability], ["Debt Level", debt], ["Savings", savings], ["Insurance Cover", insurance]] as Array<[string, number | null]> };
}

export default function Twin() {
  const { c } = useTheme();
  const [tab, setTab] = useState<Tab>("Overview");
  const state = useAsync(async () => {
    const [profile, dashboard] = await Promise.all([api.profile.get(), api.dashboard.get()]);
    return { profile, dashboard };
  }, []);

  const body = () => {
    if (state.loading && !state.data) return <View style={{ gap: 12 }}><Skeleton height={200} /><Skeleton height={100} /></View>;
    if (state.error || !state.data) return <ErrorState error={state.error ?? new Error("Could not load.")} onRetry={state.reload} />;
    const { profile: p, dashboard } = state.data;
    const m = dashboard.metrics;
    const h = healthScores(m, p);
    const row = (label: string, sub: string, value: string, key: string) => (
      <View key={key} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 11, gap: 10 }}>
        <View style={{ flex: 1 }}>
          <T size={14} weight="medium" numberOfLines={1}>{label}</T>
          <T size={11} faint>{sub}</T>
        </View>
        <T size={14} weight="semi">{value}</T>
      </View>
    );
    const list = (items: React.ReactNode[], empty: string) =>
      items.length ? (
        <Card style={{ paddingVertical: 4 }}>{items.map((it, i) => <View key={i}>{i > 0 && <Divider />}{it}</View>)}</Card>
      ) : (
        <EmptyState title={empty} hint="Add it from Setup." />
      );

    if (tab === "Income")
      return list(p.income.map((r) => row(r.label, `${nice(r.type)} · ${nice(r.frequency)} · ${r.variability}`, formatINR(r.amount), r.id)), "No income added");
    if (tab === "Assets")
      return (
        <View style={{ gap: 12 }}>
          {list([
            ...p.accounts.map((r) => row(r.label, `${nice(r.type)} account`, formatINR(r.balance), r.id)),
            ...p.assets.map((r) => row(r.label, `${nice(r.type)} · ${nice(r.liquidity)}`, formatINR(r.estimatedValue), r.id)),
            ...p.investments.map((r) => row(r.instrument, `${nice(r.assetClass)} · invested ${formatINR(r.investedValue)}`, formatINR(r.currentValue), r.id)),
          ], "No assets added")}
        </View>
      );
    if (tab === "Liabilities")
      return list(p.liabilities.map((r) => row(r.label, `${nice(r.type)} · ${r.annualRatePct}% p.a.${r.emi ? ` · EMI ${formatINR(r.emi)}` : ""}`, formatINR(r.balance), r.id)), "No debts added");

    return (
      <View style={{ gap: 16 }}>
        <Card style={{ gap: 14 }}>
          <T weight="semi">Your Financial Health</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
            <ScoreRing score={h.overall} />
            <View style={{ flex: 1, gap: 8 }}>
              {h.rows.map(([label, v]) => (
                <View key={label} style={{ gap: 3 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <T size={12} dim>{label}</T>
                    <T size={12} weight="semi">{v ?? "—"}</T>
                  </View>
                  <Progress value={(v ?? 0) / 100} height={4} color={v == null ? c.border : v >= 75 ? c.positive : v >= 50 ? c.warning : c.danger} />
                </View>
              ))}
            </View>
          </View>
          <Alert tone={h.overall >= 75 ? "success" : "warning"}>
            {h.overall >= 75 ? "You're doing well. A few areas can be improved to build a stronger financial future." : "A few areas need attention. Adding more detail makes this estimate more accurate."}
          </Alert>
          <T size={11} faint>Estimated on your device from income steadiness, debt payments vs income, savings rate and insurance cover.</T>
        </Card>

        <Card style={{ gap: 6 }}>
          <T weight="semi">Net Worth</T>
          <Text style={{ fontFamily: fonts.serif, fontSize: 32, color: c.text }}>{formatINR(m.netWorth)}</Text>
          <T size={12} dim>{formatINR(m.totalAssets)} assets · {formatINR(m.totalLiabilities)} debt</T>
          <Divider />
          <T size={12} dim>Emergency fund: {formatMonths(m.emergencyBufferMonths)} · Profile {Math.round(p.completeness * 100)}% complete</T>
          <T size={11} faint>Snapshot v{p.dataVersion} · {formatDate(p.createdAt)}</T>
        </Card>
      </View>
    );
  };

  return (
    <Screen onRefresh={state.reload} refreshing={state.loading && !!state.data}>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Financial Twin" /></View>
      <ChipRow>{TABS.map((t) => <Chip key={t} label={t} active={tab === t} onPress={() => setTab(t)} />)}</ChipRow>
      {body()}
      <Button label="Edit my financial details" variant="secondary" icon="create-outline" onPress={() => router.push("/onboarding")} />
    </Screen>
  );
}
