import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { fonts, useTheme } from "@/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? c.text} />;
}

/* ---------------------------------------------------------------- typography */

export function T({
  children,
  style,
  size = 14,
  dim,
  faint,
  weight = "regular",
  serif,
  color,
  numberOfLines,
  align,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  size?: number;
  dim?: boolean;
  faint?: boolean;
  weight?: "regular" | "medium" | "semi";
  serif?: boolean;
  color?: string;
  numberOfLines?: number;
  align?: "left" | "center" | "right";
}) {
  const { c } = useTheme();
  const family = serif ? fonts.serif : weight === "semi" ? fonts.sansSemi : weight === "medium" ? fonts.sansMedium : fonts.sans;
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[{ fontFamily: family, fontSize: size, color: color ?? (faint ? c.textFaint : dim ? c.textDim : c.text), textAlign: align }, style]}
    >
      {children}
    </Text>
  );
}

/* ------------------------------------------------------------------- brand */

export function Logo({ size = 22 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Svg width={size + 4} height={size + 4} viewBox="0 0 24 24" fill="none">
        <Path d="M12 2 21 7v10l-9 5-9-5V7l9-5Z" stroke={c.brand} strokeWidth={1.6} strokeLinejoin="round" />
        <Path d="M12 2v20M3 7l18 10M21 7 3 17" stroke={c.brand} strokeWidth={1.1} strokeOpacity={0.7} />
      </Svg>
      <Text style={{ fontFamily: fonts.serif, fontSize: size - 4, letterSpacing: 1.5, color: c.text }}>KAYVYAS</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ layout */

export function Screen({
  children,
  scroll = true,
  padded = true,
  onRefresh,
  refreshing,
  bottomPad = 24,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  bottomPad?: number;
  footer?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: padded ? 20 : 0, paddingBottom: bottomPad, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.brand} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, paddingHorizontal: padded ? 20 : 0 }}>{children}</View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {body}
      {footer}
    </View>
  );
}

/** Top bar for main tabs: logo, bell, more. */
export function AppBar({ signals = 0 }: { signals?: number }) {
  const { c } = useTheme();
  return (
    <View style={s.appBar}>
      <Logo />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Pressable onPress={() => router.push("/notifications")} hitSlop={10} style={s.iconBtn} accessibilityLabel="Signals and notifications">
          <Icon name="notifications-outline" size={22} />
          {signals > 0 && (
            <View style={[s.badge, { backgroundColor: c.warning }]}>
              <Text style={{ color: "#fff", fontSize: 10, fontFamily: fonts.sansSemi }}>{signals}</Text>
            </View>
          )}
        </Pressable>
        <Pressable onPress={() => router.push("/more")} hitSlop={10} style={s.iconBtn} accessibilityLabel="More options">
          <Icon name="ellipsis-horizontal" size={22} />
        </Pressable>
      </View>
    </View>
  );
}

/** Top bar for pushed screens: back arrow + title. */
export function BackBar({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <View style={s.backBar}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} hitSlop={12} style={s.iconBtn} accessibilityLabel="Go back">
        <Icon name="arrow-back" size={22} />
      </Pressable>
      <T size={17} weight="semi" style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </T>
      {right}
    </View>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ gap: 4, marginTop: 4 }}>
      <Text style={{ fontFamily: fonts.serif, fontSize: 28, color: useTheme().c.text }}>{title}</Text>
      {subtitle ? <T dim size={14}>{subtitle}</T> : null}
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
      <T weight="semi" size={15}>{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <T size={12} color={c.brand} weight="medium">{action}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------------------------------------------------------- surfaces */

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const { c } = useTheme();
  const base: ViewStyle = { backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 16, padding: 16 };
  if (onPress) return <Pressable onPress={onPress} style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
  return <View style={[base, style]}>{children}</View>;
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "warning" | "danger" | "success"; title?: string; children?: ReactNode }) {
  const { c } = useTheme();
  const map = {
    info: { bg: c.surface2, fg: c.textDim, icon: "information-circle-outline" as IconName },
    warning: { bg: c.warningSoft, fg: c.warning, icon: "alert-circle-outline" as IconName },
    danger: { bg: c.dangerSoft, fg: c.danger, icon: "warning-outline" as IconName },
    success: { bg: c.positiveSoft, fg: c.positive, icon: "checkmark-circle-outline" as IconName },
  }[tone];
  return (
    <View style={{ backgroundColor: map.bg, borderRadius: 12, padding: 12, flexDirection: "row", gap: 10 }}>
      <Icon name={map.icon} size={18} color={map.fg} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <T weight="semi" size={13} color={map.fg}>{title}</T> : null}
        {typeof children === "string" ? <T size={13} color={c.text}>{children}</T> : children}
      </View>
    </View>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "warning" | "danger" | "positive" }) {
  const { c } = useTheme();
  const map = {
    neutral: [c.surface2, c.textDim],
    brand: [c.brandSoft, c.brand],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
    positive: [c.positiveSoft, c.positive],
  }[tone];
  return (
    <View style={{ backgroundColor: map[0], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      <T size={11} weight="medium" color={map[1]}>{children}</T>
    </View>
  );
}

export function Progress({ value, color, height = 6 }: { value: number; color?: string; height?: number }) {
  const { c } = useTheme();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: c.surface2, overflow: "hidden" }}>
      <View style={{ width: `${pct * 100}%`, height: "100%", borderRadius: height, backgroundColor: color ?? c.brand }} />
    </View>
  );
}

export function Skeleton({ height = 80 }: { height?: number }) {
  const { c } = useTheme();
  return <View style={{ height, borderRadius: 16, backgroundColor: c.surface2, opacity: 0.6 }} />;
}

export function Divider() {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.border }} />;
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Alert tone="danger" title="Something went wrong">{error.message}</Alert>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyState({ icon = "file-tray-outline", title, hint }: { icon?: IconName; title: string; hint?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 28, gap: 6 }}>
      <Icon name={icon} size={30} color={c.textFaint} />
      <T weight="semi">{title}</T>
      {hint ? <T dim size={13} align="center">{hint}</T> : null}
    </View>
  );
}

/* ---------------------------------------------------------------- controls */

export function Button({
  label,
  onPress,
  variant = "primary",
  loading,
  disabled,
  icon,
  trailingIcon,
  size = "lg",
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  trailingIcon?: IconName;
  size?: "lg" | "sm";
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const v = {
    primary: { bg: c.brand, fg: c.brandText, border: c.brand },
    secondary: { bg: "transparent", fg: c.text, border: c.border },
    ghost: { bg: "transparent", fg: c.brand, border: "transparent" },
    danger: { bg: c.dangerSoft, fg: c.danger, border: c.danger },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => [
        {
          backgroundColor: v.bg,
          borderColor: v.border,
          borderWidth: 1,
          borderRadius: size === "lg" ? 14 : 10,
          paddingVertical: size === "lg" ? 15 : 8,
          paddingHorizontal: size === "lg" ? 18 : 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          opacity: off ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={v.fg} /> : icon ? <Icon name={icon} size={size === "lg" ? 18 : 15} color={v.fg} /> : null}
      <T weight="semi" size={size === "lg" ? 15 : 13} color={v.fg}>{label}</T>
      {trailingIcon && !loading ? <Icon name={trailingIcon} size={16} color={v.fg} /> : null}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  icon,
  secure,
  style,
  ...rest
}: TextInputProps & { label?: string; hint?: string; icon?: IconName; secure?: boolean }) {
  const { c } = useTheme();
  const [hidden, setHidden] = useState(!!secure);
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <T size={12} weight="medium" dim>{label}</T> : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: c.surface,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: focus ? c.brand : c.border,
          paddingHorizontal: 14,
        }}
      >
        {icon ? <Icon name={icon} size={18} color={c.textFaint} /> : null}
        <TextInput
          {...rest}
          secureTextEntry={secure ? hidden : rest.secureTextEntry}
          onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
          placeholderTextColor={c.textFaint}
          style={[{ flex: 1, paddingVertical: 14, fontFamily: fonts.sans, fontSize: 15, color: c.text }, style]}
        />
        {secure ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={8} accessibilityLabel={hidden ? "Show password" : "Hide password"}>
            <Icon name={hidden ? "eye-off-outline" : "eye-outline"} size={18} color={c.textFaint} />
          </Pressable>
        ) : null}
      </View>
      {hint ? <T size={11} faint>{hint}</T> : null}
    </View>
  );
}

export function MoneyField(props: { label?: string; hint?: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <Field
      label={props.label}
      hint={props.hint}
      value={props.value}
      onChangeText={(t) => props.onChange(t.replace(/[^0-9.]/g, ""))}
      keyboardType="decimal-pad"
      placeholder={props.placeholder ?? "0"}
      icon="cash-outline"
    />
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: active ? c.brand : c.surface,
        borderWidth: 1,
        borderColor: active ? c.brand : c.border,
      }}
    >
      {icon ? <Icon name={icon} size={14} color={active ? c.brandText : c.textDim} /> : null}
      <T size={13} weight="medium" color={active ? c.brandText : c.textDim}>{label}</T>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

export function IconTile({ icon, tint, size = 40 }: { icon: IconName; tint: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: tint + "26", alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={size * 0.5} color={tint} />
    </View>
  );
}

const s = StyleSheet.create({
  appBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 12 },
  backBar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  iconBtn: { padding: 6 },
  badge: { position: "absolute", top: 0, right: 0, minWidth: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
});
