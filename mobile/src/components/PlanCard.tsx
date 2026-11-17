import type { PlanTodayResponse } from "@afi/shared-types";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Icon, T } from "@/components/ui";
import { formatINR } from "@/lib/format";
import { fonts, useTheme } from "@/theme";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Dashboard hero: today's safe-to-spend, how much is left and why it moved. */
export function PlanCard({ data, onAdd }: { data: PlanTodayResponse; onAdd: () => void }) {
  const { c } = useTheme();
  const { plan, change, basis } = data;
  const over = plan.leftTodayMinor < 0;
  const used = plan.dailyLimitMinor > 0 ? Math.min(1, plan.spentTodayMinor / plan.dailyLimitMinor) : plan.spentTodayMinor > 0 ? 1 : 0;
  const month = MONTHS[Number(plan.periodEnd.slice(5, 7)) - 1];
  const accent = plan.status === "over" ? "#FFB4AB" : plan.status === "tight" ? "#FFD79A" : "#BFF0D4";

  if (!basis.hasIncome) {
    return (
      <Pressable onPress={() => router.push("/onboarding")} style={{ backgroundColor: c.brand, borderRadius: 20, padding: 18, gap: 8 }} accessibilityRole="button">
        <T size={12} color="#F5D9DC">Safe to spend today</T>
        <Text style={{ fontFamily: fonts.serif, fontSize: 24, color: "#fff" }}>Add your income to start</Text>
        <T size={13} color="#F5D9DC">Your daily limit is worked out from income, fixed commitments and savings. Tap to add them.</T>
      </Pressable>
    );
  }

  return (
    <View style={{ backgroundColor: c.brand, borderRadius: 20, padding: 18, gap: 10 }}>
      <Pressable onPress={() => router.push("/plan")} accessibilityRole="button" accessibilityLabel="See how today's limit is calculated" style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T size={12} color="#F5D9DC">{over ? "Over today's limit by" : "Safe to spend today"}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <T size={12} color="#F5D9DC">How?</T>
            <Icon name="information-circle-outline" size={16} color="#F5D9DC" />
          </View>
        </View>
        <Text style={{ fontFamily: fonts.serif, fontSize: 40, color: over ? accent : "#fff" }} accessibilityRole="header">
          {formatINR(Math.abs(plan.leftTodayMinor))}
        </Text>
        <T size={12} color="#F5D9DC">
          {formatINR(plan.spentTodayMinor)} spent of {formatINR(plan.dailyLimitMinor)} · {plan.daysRemaining} day{plan.daysRemaining === 1 ? "" : "s"} left in {month}
        </T>
      </Pressable>

      <View style={{ height: 6, borderRadius: 3, backgroundColor: "#ffffff33", overflow: "hidden" }}>
        <View style={{ width: `${Math.round(used * 100)}%`, height: 6, borderRadius: 3, backgroundColor: accent }} />
      </View>

      {change && change.deltaMinor !== 0 ? (
        <Pressable onPress={() => router.push("/plan")} style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityRole="button">
          <Icon name={change.deltaMinor > 0 ? "trending-up" : "trending-down"} size={16} color={accent} />
          <T size={12} color="#fff" style={{ flex: 1 }}>
            Daily limit {change.deltaMinor > 0 ? "up" : "down"} {formatINR(Math.abs(change.deltaMinor))} since {change.fromDate.slice(8, 10)} {MONTHS[Number(change.fromDate.slice(5, 7)) - 1]}. Why?
          </T>
          <Icon name="chevron-forward" size={14} color="#F5D9DC" />
        </Pressable>
      ) : plan.status === "over" && plan.dailyLimitMinor === 0 ? (
        <T size={12} color="#fff">Commitments, savings and spending already use this month's income. Tap How? for the breakdown.</T>
      ) : plan.tomorrowLimitMinor != null && plan.spentTodayMinor > 0 ? (
        <T size={12} color="#F5D9DC">If you stop here, tomorrow's limit is {formatINR(plan.tomorrowLimitMinor)}.</T>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10, marginTop: 2 }}>
        <Pressable onPress={onAdd} accessibilityRole="button" style={{ flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderRadius: 12, paddingVertical: 11 }}>
          <Icon name="add" size={18} color={c.brand} />
          <T weight="semi" size={14} color={c.brand}>Quick add</T>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: "/plan", params: { simulate: "1" } })} accessibilityRole="button" style={{ flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderColor: "#ffffff66", borderWidth: 1, borderRadius: 12, paddingVertical: 11 }}>
          <Icon name="help-circle-outline" size={18} color="#fff" />
          <T weight="semi" size={14} color="#fff">Can I afford…?</T>
        </Pressable>
      </View>
    </View>
  );
}
