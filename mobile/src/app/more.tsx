import { router, type Href } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, T, type IconName } from "@/components/ui";
import { useAuth } from "@/state/auth";
import { useTheme } from "@/theme";

const ITEMS: Array<{ icon: IconName; title: string; hint: string; to: Href }> = [
  { icon: "speedometer-outline", title: "Today's plan", hint: "Your daily limit and how it is calculated", to: "/plan" },
  { icon: "cloud-upload-outline", title: "Import statement", hint: "Add transactions from a CSV bank statement", to: "/import" },
  { icon: "cube-outline", title: "Financial Twin", hint: "View and edit your complete financial profile", to: "/twin" },
  { icon: "flag-outline", title: "Goals", hint: "Manage your short and long-term goals", to: "/goals" },
  { icon: "time-outline", title: "History", hint: "View past insights and recommendations", to: "/history" },
  { icon: "options-outline", title: "Mode", hint: "Calm or Roast, set temperature", to: "/mode" },
  { icon: "person-outline", title: "Profile", hint: "Edit your personal information", to: "/profile" },
  { icon: "settings-outline", title: "Settings", hint: "Preferences and app settings", to: "/settings" },
  { icon: "shield-outline", title: "Security & Privacy", hint: "Manage your data and permissions", to: "/privacy" },
  { icon: "key-outline", title: "Data consents", hint: "What you allowed us to read, and revoke it", to: "/consents" },
  { icon: "help-circle-outline", title: "Help & Support", hint: "Get support or contact us", to: "/help" },
];

export default function More() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const go = (to: Href) => router.replace(to);

  return (
    <View style={{ flex: 1, backgroundColor: "#0007" }}>
      <Pressable style={{ flex: 1 }} onPress={() => router.back()} accessibilityLabel="Close menu" />
      <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingBottom: insets.bottom + 8, maxHeight: "85%" }}>
        <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 6 }} />
        <ScrollView>
          {ITEMS.map((it) => (
            <Pressable key={it.title} onPress={() => go(it.to)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 13, opacity: pressed ? 0.6 : 1 })}>
              <Icon name={it.icon} size={22} color={c.brand} />
              <View style={{ flex: 1 }}>
                <T weight="semi">{it.title}</T>
                <T size={12} dim>{it.hint}</T>
              </View>
              <Icon name="chevron-forward" size={18} color={c.textFaint} />
            </Pressable>
          ))}
          <Pressable onPress={() => void logout()} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 14 }}>
            <Icon name="log-out-outline" size={22} color={c.danger} />
            <T weight="semi" color={c.danger} style={{ flex: 1 }}>Sign Out</T>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}
