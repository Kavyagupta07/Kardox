import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { fonts, useTheme } from "@/theme";

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.brand,
        tabBarInactiveTintColor: c.textFaint,
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 11 },
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={String(color)} /> }} />
      <Tabs.Screen name="analyze" options={{ title: "Analyze", tabBarIcon: ({ color, size }) => <Ionicons name="stats-chart-outline" size={size} color={String(color)} /> }} />
      <Tabs.Screen name="transactions" options={{ title: "Transactions", tabBarIcon: ({ color, size }) => <Ionicons name="swap-vertical-outline" size={size} color={String(color)} /> }} />
    </Tabs>
  );
}
