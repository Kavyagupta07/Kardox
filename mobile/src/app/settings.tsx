import { router } from "expo-router";
import Constants from "expo-constants";
import { Pressable, View } from "react-native";
import { BackBar, Card, Chip, ChipRow, Divider, Icon, Screen, T, type IconName } from "@/components/ui";
import { BASE } from "@/lib/api";
import { useMode } from "@/state/mode";
import { useTheme, type ThemePref } from "@/theme";

export default function Settings() {
  const { c, pref, setPref } = useTheme();
  const { mode } = useMode();
  const themes: Array<[ThemePref, string]> = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];

  const link = (icon: IconName, label: string, value: string | undefined, to: Parameters<typeof router.push>[0]) => (
    <Pressable onPress={() => router.push(to)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
      <Icon name={icon} size={20} color={c.brand} />
      <T style={{ flex: 1 }}>{label}</T>
      {value ? <T size={13} dim>{value}</T> : null}
      <Icon name="chevron-forward" size={16} color={c.textFaint} />
    </Pressable>
  );

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Settings" /></View>
      <Card style={{ gap: 10 }}>
        <T weight="semi">Appearance</T>
        <ChipRow>{themes.map(([v, l]) => <Chip key={v} label={l} active={pref === v} onPress={() => setPref(v)} />)}</ChipRow>
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        {link("options-outline", "Assistant mode", mode === "roast" ? "Roast" : "Calm", "/mode")}
        <Divider />
        {link("person-outline", "Profile", undefined, "/profile")}
        <Divider />
        {link("shield-outline", "Security & Privacy", undefined, "/privacy")}
        <Divider />
        {link("construct-outline", "Financial details", undefined, "/onboarding")}
      </Card>
      <Card style={{ gap: 4 }}>
        <T size={12} faint>Money & Maps v{Constants.expoConfig?.version ?? "1.0.0"}</T>
        <T size={11} faint>Connected to {BASE}</T>
      </Card>
    </Screen>
  );
}
