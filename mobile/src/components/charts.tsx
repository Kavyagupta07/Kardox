import { View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { T } from "@/components/ui";
import { useTheme } from "@/theme";

export interface Slice {
  name: string;
  value: number;
}

export function Donut({ data, size = 150, stroke = 18, centerValue, centerLabel }: { data: Slice[]; size?: number; stroke?: number; centerValue?: string; centerLabel?: string }) {
  const { c } = useTheme();
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0);
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface2} strokeWidth={stroke} fill="none" />
          {total > 0 &&
            data.map((d, i) => {
              const len = (Math.max(0, d.value) / total) * circ;
              const el = (
                <Circle
                  key={d.name}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={c.chart[i % c.chart.length]}
                  strokeWidth={stroke}
                  fill="none"
                  strokeDasharray={`${Math.max(0, len - 2)} ${circ}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </G>
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        {centerValue ? <T serif size={20}>{centerValue}</T> : null}
        {centerLabel ? <T size={11} faint>{centerLabel}</T> : null}
      </View>
    </View>
  );
}

export function ScoreRing({ score, size = 120, stroke = 10 }: { score: number; size?: number; stroke?: number }) {
  const { c } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 75 ? c.positive : score >= 50 ? c.warning : c.danger;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface2} strokeWidth={stroke} fill="none" />
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${pct * circ} ${circ}`} />
        </G>
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <T serif size={size * 0.3}>{Math.round(score)}</T>
        <T size={11} faint>/100</T>
      </View>
    </View>
  );
}

export function Legend({ data, format }: { data: Slice[]; format: (v: number) => string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      {data.map((d, i) => (
        <View key={d.name} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.chart[i % c.chart.length] }} />
          <T size={12} dim style={{ flex: 1 }} numberOfLines={1}>{d.name}</T>
          <T size={12} weight="medium">{format(d.value)}</T>
        </View>
      ))}
    </View>
  );
}

export function ComparisonBars({ data, format }: { data: Slice[]; format: (v: number) => string }) {
  const { c } = useTheme();
  const max = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  return (
    <View style={{ gap: 10 }}>
      {data.map((d, i) => (
        <View key={d.name} style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T size={12} dim>{d.name}</T>
            <T size={12} weight="medium">{format(d.value)}</T>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: "hidden" }}>
            <View style={{ width: `${(Math.abs(d.value) / max) * 100}%`, height: "100%", backgroundColor: c.chart[i % c.chart.length], borderRadius: 4 }} />
          </View>
        </View>
      ))}
    </View>
  );
}
