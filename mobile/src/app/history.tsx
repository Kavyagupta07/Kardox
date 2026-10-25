import { useState } from "react";
import { Pressable, View } from "react-native";
import { ScenarioView } from "@/components/ScenarioView";
import { BackBar, Card, EmptyState, ErrorState, Icon, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { TYPE_LABEL } from "@/lib/scenarios";
import { useAsync } from "@/lib/useAsync";
import { useTheme } from "@/theme";

export default function History() {
  const { c } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const state = useAsync(() => api.decisions.list(), []);
  const items = state.data?.decisions ?? [];

  return (
    <Screen onRefresh={state.reload} refreshing={state.loading && !!state.data}>
      <View style={{ marginHorizontal: -14 }}><BackBar title="History" /></View>
      <T dim>Every analysis you've run, reproducible from its inputs.</T>
      {state.loading && !state.data ? (
        <Skeleton height={80} />
      ) : state.error ? (
        <ErrorState error={state.error} onRetry={state.reload} />
      ) : items.length === 0 ? (
        <EmptyState icon="time-outline" title="Nothing here yet" hint="Run an analysis and it will be saved here." />
      ) : (
        items.map((d) => {
          const on = open === d.decisionId;
          return (
            <View key={d.decisionId} style={{ gap: 10 }}>
              <Pressable onPress={() => setOpen(on ? null : d.decisionId)}>
                <Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <T weight="semi" size={14} numberOfLines={2}>{d.question || TYPE_LABEL[d.type]}</T>
                    <T size={11} faint>{TYPE_LABEL[d.type]} · {formatDate(d.generatedAt)}</T>
                  </View>
                  <Icon name={on ? "chevron-up" : "chevron-down"} size={18} color={c.textFaint} />
                </Card>
              </Pressable>
              {on && <ScenarioView result={d} />}
            </View>
          );
        })
      )}
    </Screen>
  );
}
