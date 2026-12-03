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
        <Path
          d="M11.99 22.2L10.83 22.08L10.26 21.92L9.77 21.68L9.45 21.4L9.11 20.82L8.85 20.53L7.96 20.18L7.35 19.84L5.5 18.2L4.93 18.03L5.01 18.25L5.15 18.29L5.01 18.34L5.19 18.48L5.06 18.53L4.75 18.19L4.43 17.68L4.23 17.17L4.13 16.63L3.78 16.83L3.47 16.61L3.57 16.03L3.72 15.68L4.25 14.83L4.39 14.39L4.39 14.19L4.28 14.0L3.97 13.71L3.69 13.14L3.52 12.34L3.52 11.93L3.57 11.74L3.36 10.84L3.26 11.18L3.02 11.66L3.02 11.01L3.14 10.29L3.4 9.43L3.72 8.84L3.75 8.34L3.45 8.46L3.62 7.85L3.53 7.84L3.34 7.42L2.6 6.26L2.96 6.39L2.86 5.88L2.36 5.15L2.01 4.29L1.93 3.53L2.02 3.05L2.15 2.69L2.44 2.3L2.88 2.02L3.55 1.82L4.19 1.82L5.03 2.04L5.95 2.45L6.8 2.97L7.49 3.5L8.04 3.15L8.55 2.9L9.91 2.47L11.37 2.23L12.44 2.21L13.23 2.3L14.61 2.6L15.83 3.08L16.52 3.5L17.05 3.07L17.85 2.57L18.48 2.25L19.22 1.96L19.84 1.82L20.3 1.8L21.06 1.99L21.47 2.22L21.83 2.66L22.01 3.14L22.07 3.62L22.05 4.01L21.85 4.7L21.49 5.41L21.12 5.9L21.04 6.4L21.39 6.28L20.65 7.43L20.46 7.88L20.38 7.9L20.57 8.47L20.26 8.34L20.27 8.82L20.62 9.47L20.88 10.35L20.96 10.91L20.96 11.7L20.65 10.85L20.48 10.96L20.34 11.57L20.5 11.95L20.5 12.34L20.42 12.85L20.22 13.41L20.04 13.73L19.7 14.06L19.65 14.32L19.83 14.96L20.39 15.85L20.54 16.31L20.56 16.6L20.23 16.8L19.93 16.63L19.63 17.64L19.38 18.05L18.97 18.54L18.96 18.48L18.59 18.38L19.05 18.25L19.06 18.12L18.54 18.17L17.15 19.47L16.64 19.86L16.09 20.17L15.45 20.38L15.16 20.54L14.92 20.83L14.63 21.33L14.25 21.68L13.77 21.92L13.19 22.08Z"
          stroke="#998886"
          strokeWidth={1.35}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
      <Text style={{ fontFamily: fonts.serif, fontSize: size - 4, letterSpacing: 1.5, color: c.text }}>M&Ms</Text>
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
