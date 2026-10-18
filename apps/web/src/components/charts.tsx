import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactINR, formatINR } from "../lib/format";

export const CHART_COLORS = [
  "#22e39e",
  "#38bdf8",
  "#a78bfa",
  "#fbbf24",
  "#fb7185",
  "#34d399",
  "#60a5fa",
  "#f472b6",
  "#facc15",
  "#2dd4bf",
];

export interface Slice {
  name: string;
  value: number;
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: number; payload?: { name?: string } }>; label?: string }) {
  if (!active || !payload || payload.length === 0) return null;
  const name = label ?? payload[0]?.payload?.name ?? payload[0]?.name ?? "";
  const value = payload[0]?.value ?? 0;
  return (
    <div className="rounded-lg border border-line bg-surface-2/95 px-3 py-2 text-xs shadow-card backdrop-blur">
      <p className="font-medium text-ink-100">{name}</p>
      <p className="tnum mt-0.5 text-ink-300">{formatINR(value)}</p>
    </div>
  );
}

export function DonutChart({
  data,
  centerLabel,
  centerValue,
}: {
  data: Slice[];
  centerLabel?: string;
  centerValue?: string;
}) {
  const filtered = data.filter((d) => d.value > 0);
  if (filtered.length === 0) {
    return <div className="grid h-56 place-items-center text-sm text-ink-500">No data yet</div>;
  }
  return (
    <div className="relative h-56">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={filtered}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={2}
            stroke="none"
          >
            {filtered.map((entry, index) => (
              <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      {(centerLabel || centerValue) && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="text-center">
            {centerValue && <p className="tnum text-lg font-semibold text-ink-100">{centerValue}</p>}
            {centerLabel && <p className="text-[11px] uppercase tracking-wide text-ink-500">{centerLabel}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function Legend({ data }: { data: Slice[] }) {
  const filtered = data.filter((d) => d.value > 0);
  return (
    <ul className="space-y-2">
      {filtered.map((entry, index) => (
        <li key={entry.name} className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
            />
            <span className="truncate text-ink-300">{entry.name}</span>
          </span>
          <span className="tnum shrink-0 text-ink-200">{formatINR(entry.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ComparisonBars({ data }: { data: Slice[] }) {
  if (data.length === 0) return null;
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
          <XAxis type="number" hide tickFormatter={(v: number) => formatCompactINR(v)} />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#7c8aa5", fontSize: 12 }}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148,163,184,0.06)" }} />
          <Bar dataKey="value" radius={[6, 6, 6, 6]} barSize={22}>
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
