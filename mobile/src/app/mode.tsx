import { Pressable, View } from "react-native";
import { BackBar, Card, Icon, Screen, T } from "@/components/ui";
import { useMode, type RoastLevel } from "@/state/mode";
import { useTheme } from "@/theme";

const LEVELS: Array<{ label: string; sample: string }> = [
  { label: "Gentle", sample: "₹8,000 on clothes while your emergency fund is behind? Maybe pause — your wardrobe is doing fine." },
  { label: "Medium", sample: "₹8,000 on clothes while your emergency fund is behind? Your wardrobe is getting financially healthier than you are." },
  { label: "Savage", sample: "₹8,000 on clothes with an empty safety net? Bold. Your future self just filed a complaint." },
];

export default function ModeScreen() {
  const { c } = useTheme();
  const { mode, level, setMode, setLevel } = useMode();

  const card = (m: "calm" | "roast", title: string, hint: string, icon: "leaf" | "flame", tint: string, bg: string) => {
    const on = mode === m;
    return (
      <Pressable key={m} onPress={() => setMode(m)} style={{ flex: 1 }}>
        <View style={{ flex: 1, backgroundColor: on ? bg : c.surface, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? tint : c.border, padding: 16, gap: 8, alignItems: "center" }}>
          <Icon name={icon} size={28} color={tint} />
          <T weight="semi">{title}</T>
          <T size={12} dim align="center">{hint}</T>
          <Icon name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? tint : c.textFaint} />
        </View>
      </Pressable>
    );
  };

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Mode" /></View>
      <T dim>Choose how your assistant talks to you. The numbers stay the same — only the personality changes.</T>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {card("calm", "Calm Mode", "Respectful, supportive and straightforward.", "leaf", c.positive, c.positiveSoft)}
        {card("roast", "Roast Mode", "Playful, blunt and brutally honest.", "flame", c.danger, c.dangerSoft)}
      </View>

      {mode === "roast" && (
        <View style={{ gap: 12 }}>
          <View>
            <T weight="semi">Roast Temperature</T>
            <T size={12} dim>Choose how spicy you want the feedback to be.</T>
          </View>
          <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 12, padding: 4 }}>
            {LEVELS.map((l, i) => (
              <Pressable key={l.label} onPress={() => setLevel(i as RoastLevel)} style={{ flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center", backgroundColor: level === i ? c.surface : "transparent" }}>
                <T size={13} weight="semi" color={level === i ? c.danger : c.textDim}>{l.label}</T>
              </Pressable>
            ))}
          </View>
          <Card style={{ backgroundColor: c.dangerSoft, gap: 6 }}>
            <T size={11} weight="semi" color={c.danger}>PREVIEW</T>
            <T size={13} style={{ lineHeight: 20 }}>{LEVELS[level]!.sample}</T>
          </Card>
          <T size={11} faint>Roasts never shame you about debt, hardship or essentials. You can switch back any time.</T>
        </View>
      )}
    </Screen>
  );
}
