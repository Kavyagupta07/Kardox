import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { BackBar, Card, Chip, ChipRow, EmptyState, ErrorState, Icon, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useAuth } from "@/state/auth";
import { useTheme } from "@/theme";

export default function Notifications() {
  const { c } = useTheme();
  const { user } = useAuth();
  const [tab, setTab] = useState<"signals" | "notifications">("signals");
  const dash = useAsync(() => api.dashboard.get(), []);
  const d = dash.data;

  const notices: Array<{ id: string; title: string; detail?: string; onPress?: () => void }> = [];
  if (user && !user.verified) notices.push({ id: "verify", title: "Verify your email", detail: "Some features stay limited until you do." });
  if (d && d.completeness < 0.5) notices.push({ id: "complete", title: "Finish your profile", detail: "Add more details for accurate answers.", onPress: () => router.replace("/onboarding") });
  for (const w of d?.warnings ?? []) notices.push({ id: `w-${w}`, title: w });

  const dot = (t: string) => (t === "attention" ? c.warning : t === "positive" ? c.positive : c.brand);

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Signals & notifications" /></View>
      <ChipRow>
        <Chip label="Signals" active={tab === "signals"} onPress={() => setTab("signals")} />
        <Chip label={`Notifications${notices.length ? ` (${notices.length})` : ""}`} active={tab === "notifications"} onPress={() => setTab("notifications")} />
      </ChipRow>

      {dash.loading && !d ? (
        <View style={{ gap: 10 }}><Skeleton height={64} /><Skeleton height={64} /></View>
      ) : dash.error ? (
        <ErrorState error={dash.error} onRetry={dash.reload} />
      ) : tab === "signals" ? (
        d!.insights.length === 0 ? (
          <EmptyState icon="pulse-outline" title="Nothing stands out" hint="Add more data for richer signals." />
        ) : (
          d!.insights.map((s) => (
            <Card key={s.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot(s.tone) }} />
                <T weight="semi" size={14} style={{ flex: 1 }}>{s.title}</T>
              </View>
              <T size={13} dim>{s.detail}</T>
            </Card>
          ))
        )
      ) : notices.length === 0 ? (
        <EmptyState icon="checkmark-done-outline" title="You're all caught up" />
      ) : (
        notices.map((n) => (
          <Pressable key={n.id} onPress={n.onPress} disabled={!n.onPress}>
            <Card style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <Icon name="alert-circle-outline" size={20} color={c.warning} />
              <View style={{ flex: 1 }}>
                <T weight="semi" size={14}>{n.title}</T>
                {n.detail ? <T size={12} dim>{n.detail}</T> : null}
              </View>
              {n.onPress ? <Icon name="chevron-forward" size={18} color={c.textFaint} /> : null}
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}
