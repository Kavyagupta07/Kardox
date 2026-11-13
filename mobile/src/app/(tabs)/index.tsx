import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PlanCard } from "@/components/PlanCard";
import { QuickAdd } from "@/components/QuickAdd";
import { Donut, Legend, type Slice } from "@/components/charts";
import { Alert, AppBar, Badge, Card, EmptyState, ErrorState, Icon, IconTile, Progress, Screen, SectionHeader, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatCompactINR, formatDate, formatINR, formatMonths, formatPct, greeting, localDate, monthlyAmount } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { useAuth } from "@/state/auth";
import { fonts, useTheme } from "@/theme";

export default function Dashboard() {
  const { c } = useTheme();
  const { user } = useAuth();
  const [addOpen, setAddOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const state = useAsync(async () => {
    const [dashboard, profile, plan] = await Promise.all([
      api.dashboard.get(),
      api.profile.get(),
      // The plan is the hero, but the rest of the dashboard should still load if it fails.
      api.plan.today(localDate()).catch(() => null),
    ]);
    return { dashboard, profile, plan };
  }, []);

  const name = user?.preferences?.displayName?.split(" ")[0] ?? "there";
  const d = state.data?.dashboard;
  const signals = d ? d.insights.filter((i) => i.tone === "attention").length + d.warnings.length + (d.completeness < 0.5 ? 1 : 0) : 0;

  const askBar = (
    <Pressable
      onPress={() => router.push("/ask")}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, margin: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border }}
    >
      <Icon name="sparkles-outline" size={18} color={c.brand} />
      <T dim style={{ flex: 1 }}>Ask AI anything about your money…</T>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }}>
        <Icon name="arrow-forward" size={16} color="#fff" />
      </View>
    </Pressable>
  );

  return (
    <Screen onRefresh={state.reload} refreshing={state.loading && !!state.data} footer={askBar}>
      <AppBar signals={signals} />
      {state.loading && !state.data ? (
        <View style={{ gap: 14 }}><Skeleton height={60} /><Skeleton height={130} /><Skeleton height={80} /><Skeleton height={160} /></View>
      ) : state.error || !state.data ? (
        <ErrorState error={state.error ?? new Error("Could not load your dashboard.")} onRetry={state.reload} />
      ) : (
        (() => {
          const { dashboard, profile, plan } = state.data;
          const m = dashboard.metrics;
          const cats = new Map<string, number>();
          for (const e of profile.expenses) cats.set(e.category, (cats.get(e.category) ?? 0) + monthlyAmount(e.amount, e.frequency));
          const spending: Slice[] = [...cats.entries()].map(([n, v]) => ({ name: n, value: Math.round(v) })).sort((a, b) => b.value - a.value).slice(0, 6);
          const income = Math.max(1, m.monthlyIncome);
          const monthLabel = new Date(m.asOf).toLocaleString("en-IN", { month: "short", year: "numeric" });
          const tone = (t: string) => (t === "attention" ? c.warning : t === "positive" ? c.positive : c.brand);
          const attention = dashboard.insights.slice(0, 5);

          return (
            <>
              <View style={{ gap: 4 }}>
                <Text style={{ fontFamily: fonts.serif, fontSize: 26, color: c.text }}>{greeting()},{"\n"}{name}</Text>
                <T dim size={12}>Here's your plan for today</T>
              </View>

              {added ? <Alert tone="success">{added}</Alert> : null}
              {plan ? (
                <PlanCard data={plan} onAdd={() => setAddOpen(true)} />
              ) : (
                <Alert tone="warning" title="Today's plan is unavailable">Pull down to try again.</Alert>
              )}

              <Card onPress={() => router.push("/import")} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <IconTile icon="cloud-upload-outline" tint={c.brand} size={36} />
                <View style={{ flex: 1 }}>
                  <T weight="semi" size={13}>Import a bank statement</T>
                  <T dim size={12}>Add a month of transactions from a CSV in one go.</T>
                </View>
                <Icon name="chevron-forward" size={18} color={c.textFaint} />
              </Card>

              <SectionHeader title={`Snapshot · ${monthLabel}`} />

              {dashboard.completeness < 0.5 && (
                <Card onPress={() => router.push("/onboarding")} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Icon name="construct-outline" size={20} color={c.brand} />
                  <View style={{ flex: 1 }}>
                    <T weight="semi" size={13}>Your profile is partly complete</T>
                    <T dim size={12}>Add a few more details for accurate answers.</T>
                  </View>
                  <Icon name="chevron-forward" size={18} color={c.textFaint} />
                </Card>
              )}

              <Pressable onPress={() => router.push("/twin")} style={{ backgroundColor: c.brand, borderRadius: 18, padding: 18, gap: 6 }}>
                <T size={12} color="#F5D9DC">Net Worth</T>
                <Text style={{ fontFamily: fonts.serif, fontSize: 34, color: "#fff" }}>{formatINR(m.netWorth)}</Text>
                <T size={12} color="#F5D9DC">{formatCompactINR(m.totalAssets)} assets · {formatCompactINR(m.totalLiabilities)} debt</T>
              </Pressable>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Stat label="Monthly income" value={formatINR(m.monthlyIncome)} />
                <Stat label="Available cash" value={formatINR(m.availableCashFlow)} color={m.availableCashFlow < 0 ? c.danger : undefined} />
                <Stat label="Savings rate" value={formatPct(m.savingsRatePct, 0)} color={m.savingsRatePct != null && m.savingsRatePct >= 15 ? c.positive : undefined} />
              </View>

              <SectionHeader title="What needs your attention" action="See all" onAction={() => router.push("/notifications")} />
              {dashboard.warnings.map((w) => <Alert key={w} tone="warning">{w}</Alert>)}
              {attention.length === 0 && dashboard.warnings.length === 0 ? (
                <Card><T dim size={13}>Nothing stands out right now. Add more data for richer signals.</T></Card>
              ) : (
                <View style={{ gap: 8 }}>
                  {attention.map((i) => (
                    <View key={i.id} style={{ flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: c.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: c.border }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone(i.tone) }} />
                      <View style={{ flex: 1 }}>
                        <T size={13} weight="medium">{i.title}</T>
                        <T size={12} dim>{i.detail}</T>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <SectionHeader title="This month" />
              <Card style={{ gap: 14 }}>
                <MonthRow icon="arrow-down-circle-outline" label="Income" value={formatINR(m.monthlyIncome)} pct={1} color={c.positive} />
                <MonthRow icon="arrow-up-circle-outline" label="Spending" value={formatINR(m.monthlyExpenses)} pct={m.monthlyExpenses / income} color={c.warning} />
                <MonthRow icon="leaf-outline" label="Savings" value={formatINR(Math.max(0, m.availableCashFlow))} pct={Math.max(0, m.availableCashFlow) / income} color={c.brand} />
              </Card>

              <SectionHeader title="Spending by category" />
              <Card>
                {spending.length === 0 ? (
                  <EmptyState title="No expenses recorded yet" hint="Add expenses to see your breakdown." />
                ) : (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                    <Donut data={spending} size={130} stroke={16} centerValue={formatCompactINR(m.monthlyExpenses)} centerLabel="per month" />
                    <Legend data={spending} format={(v) => formatINR(v * 100)} />
                  </View>
                )}
              </Card>

              <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <IconTile icon="shield-outline" tint={m.emergencyBufferMonths != null && m.emergencyBufferMonths >= 3 ? c.positive : c.warning} />
                <View style={{ flex: 1 }}>
                  <T dim size={12}>Emergency fund</T>
                  <T weight="semi" size={18}>{formatMonths(m.emergencyBufferMonths)}</T>
                </View>
                {m.emergencyBufferMonths != null && (
                  <Badge tone={m.emergencyBufferMonths >= 3 ? "positive" : "warning"}>{m.emergencyBufferMonths >= 3 ? "On track" : "Below target"}</Badge>
                )}
              </Card>

              <SectionHeader title="Active goals" action="Manage" onAction={() => router.push("/goals")} />
              <Card style={{ gap: 14 }}>
                {dashboard.goals.length === 0 ? (
                  <EmptyState icon="flag-outline" title="No goals yet" hint="Set a target and date to see a monthly plan." />
                ) : (
                  dashboard.goals.slice(0, 3).map((g) => {
                    const pct = g.targetAmount > 0 ? g.currentSaved / g.targetAmount : 0;
                    return (
                      <View key={g.id} style={{ gap: 6 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <T weight="medium" size={13}>{g.title}</T>
                          <T size={12} dim>{Math.round(pct * 100)}%</T>
                        </View>
                        <Progress value={pct} />
                        <T size={11} faint>{formatINR(g.currentSaved)} / {formatINR(g.targetAmount)} · by {formatDate(g.targetDate)}</T>
                      </View>
                    );
                  })
                )}
              </Card>

              <SectionHeader title="Recent transactions" action="View all" onAction={() => router.push("/transactions")} />
              <Card style={{ gap: 12 }}>
                {dashboard.recentTransactions.length === 0 ? (
                  <EmptyState title="No transactions yet" />
                ) : (
                  dashboard.recentTransactions.slice(0, 5).map((t) => (
                    <View key={t.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <T size={13} weight="medium" numberOfLines={1}>{t.description}</T>
                        <T size={11} faint>{t.category} · {formatDate(t.occurredAt)}</T>
                      </View>
                      <T size={13} weight="semi" color={t.direction === "credit" ? c.positive : c.text}>
                        {t.direction === "credit" ? "+" : "−"}{formatINR(t.amountMinor)}
                      </T>
                    </View>
                  ))
                )}
              </Card>
            </>
          );
        })()
      )}
      <QuickAdd
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={(t) => {
          setAddOpen(false);
          setAdded(`Added ${t.description} · ${formatINR(t.amountMinor)}`);
          state.reload();
        }}
      />
    </Screen>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 12, gap: 4 }}>
      <T size={10} faint numberOfLines={1}>{label}</T>
      <T weight="semi" size={14} color={color} numberOfLines={1}>{value}</T>
    </View>
  );
}

function MonthRow({ icon, label, value, pct, color }: { icon: React.ComponentProps<typeof Icon>["name"]; label: string; value: string; pct: number; color: string }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name={icon} size={16} color={color} />
        <T size={13} style={{ flex: 1 }}>{label}</T>
        <T size={13} weight="semi">{value}</T>
      </View>
      <Progress value={pct} color={color} height={5} />
    </View>
  );
}
