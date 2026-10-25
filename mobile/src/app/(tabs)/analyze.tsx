import { router } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { AppBar, Card, EmptyState, Icon, IconTile, PageTitle, Screen, SectionHeader, T } from "@/components/ui";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/relative";
import { TOOLS, TYPE_LABEL } from "@/lib/scenarios";
import { useAsync } from "@/lib/useAsync";
import { fonts, useTheme } from "@/theme";

export default function Analyze() {
  const { c } = useTheme();
  const [q, setQ] = useState("");
  const recent = useAsync(() => api.decisions.list(), []);
  const tint = (t: string) => (t === "positive" ? c.positive : t === "brand" ? c.brand : t === "warning" ? c.warning : c.chart[5]!);
  const ask = () => {
    const text = q.trim();
    if (text) router.push({ pathname: "/ask", params: { q: text } });
  };
  const decisions = recent.data?.decisions ?? [];

  return (
    <Screen onRefresh={recent.reload} refreshing={recent.loading && !!recent.data}>
      <AppBar />
      <PageTitle title="Analyze" subtitle="Get insights, run scenarios, and make better decisions." />

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border, paddingLeft: 14, paddingRight: 8, paddingVertical: 8 }}>
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={ask}
          returnKeyType="send"
          placeholder="Can I afford a ₹12,000 phone?"
          placeholderTextColor={c.textFaint}
          style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14, color: c.text, paddingVertical: 6 }}
        />
        <Pressable onPress={ask} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }} accessibilityLabel="Ask">
          <Icon name="arrow-forward" size={16} color="#fff" />
        </Pressable>
      </View>

      <SectionHeader title="Popular tools" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {TOOLS.map((t) => (
          <Card key={t.type} onPress={() => router.push({ pathname: "/scenario", params: { type: t.type } })} style={{ width: "48%", flexGrow: 1, gap: 10 }}>
            <IconTile icon={t.icon} tint={tint(t.tint)} />
            <View style={{ gap: 2 }}>
              <T weight="semi" size={14}>{t.title}</T>
              <T size={12} dim>{t.blurb}</T>
            </View>
          </Card>
        ))}
      </View>
      <Card onPress={() => router.push({ pathname: "/scenario", params: { type: "buy_now_vs_wait" } })} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconTile icon="hourglass-outline" tint={c.chart[5]!} />
        <View style={{ flex: 1 }}>
          <T weight="semi" size={14}>Buy now vs wait</T>
          <T size={12} dim>See what delaying a purchase saves</T>
        </View>
        <Icon name="chevron-forward" size={18} color={c.textFaint} />
      </Card>

      <SectionHeader title="Recent analyses" action={decisions.length > 4 ? "See all" : undefined} onAction={() => router.push("/history")} />
      <Card style={{ paddingVertical: 4 }}>
        {decisions.length === 0 ? (
          <EmptyState icon="analytics-outline" title="No analyses yet" hint="Run a tool above and it will be saved here." />
        ) : (
          decisions.slice(0, 4).map((d, i) => (
            <Pressable key={d.decisionId} onPress={() => router.push("/history")} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <View style={{ flex: 1 }}>
                <T size={13} weight="medium" numberOfLines={1}>{d.question || TYPE_LABEL[d.type]}</T>
                <T size={11} faint>{relativeTime(d.generatedAt)}</T>
              </View>
              <Icon name="chevron-forward" size={16} color={c.textFaint} />
            </Pressable>
          ))
        )}
      </Card>
    </Screen>
  );
}
