import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Logo, T } from "@/components/ui";
import { fonts, useTheme } from "@/theme";

export default function Welcome() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const grad = c.dark ? ["#1A0E10", "#2B1215", "#0E0809"] : ["#FBF3EE", "#F3D9CC", "#E9BFB0"];
  return (
    <LinearGradient colors={grad as [string, string, string]} style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }}>
      <View style={{ paddingHorizontal: 24 }}>
        <Logo size={26} />
      </View>

      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 24, gap: 18 }}>
        <Text style={{ fontFamily: fonts.serif, fontSize: 46, lineHeight: 52, color: c.brand }}>
          Your money.{"\n"}
          <Text style={{ color: c.text }}>Understood{"\n"}as a whole.</Text>
        </Text>
        <T dim size={16} style={{ lineHeight: 24, maxWidth: 300 }}>
          An AI-powered financial intelligence platform that helps you spend, save, invest and plan better — for life.
        </T>
      </View>

      <Svg viewBox="0 0 400 140" width="100%" height={120} preserveAspectRatio="none" style={{ position: "absolute", bottom: 150, opacity: 0.5 }}>
        <Path d="M0 140 L0 90 L70 40 L130 85 L200 20 L270 80 L330 45 L400 95 L400 140Z" fill={c.brand} fillOpacity={0.18} />
        <Path d="M0 140 L0 110 L90 70 L160 105 L240 60 L320 110 L400 80 L400 140Z" fill={c.brand} fillOpacity={0.3} />
      </Svg>

      <View style={{ paddingHorizontal: 24, gap: 12 }}>
        <Button label="Get Started" trailingIcon="arrow-forward" onPress={() => router.push({ pathname: "/auth", params: { mode: "signup" } })} />
        <Button label="Log In" variant="secondary" onPress={() => router.push({ pathname: "/auth", params: { mode: "login" } })} />
        <T size={12} faint align="center" style={{ marginTop: 6 }}>Secure  •  Private  •  Built for you</T>
      </View>
    </LinearGradient>
  );
}
