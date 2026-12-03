import { useState } from "react";
import { Pressable, View } from "react-native";
import { BackBar, Card, Icon, Screen, T } from "@/components/ui";
import { useTheme } from "@/theme";

const FAQ: Array<[string, string]> = [
  ["Does Money & Maps move my money?", "No. It only calculates and explains. It never initiates payments or transfers."],
  ["Where do the numbers come from?", "From the details you enter and your recorded transactions. Every result shows its assumptions and a versioned formula."],
  ["How accurate are the answers?", "Each answer shows how sure it is, based on how complete your profile is. Adding more detail raises confidence."],
  ["Can I connect my bank?", "Not yet. For now, details are added manually from Financial Twin."],
  ["What are Calm and Roast modes?", "Personality settings for the assistant. Roast is playful and blunt and is always opt-in."],
];

export default function Help() {
  const { c } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Help & Support" /></View>
      {FAQ.map(([q, a], i) => (
        <Pressable key={q} onPress={() => setOpen(open === i ? null : i)}>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T weight="semi" style={{ flex: 1 }}>{q}</T>
              <Icon name={open === i ? "chevron-up" : "chevron-down"} size={16} color={c.textFaint} />
            </View>
            {open === i ? <T dim size={13} style={{ lineHeight: 20 }}>{a}</T> : null}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
