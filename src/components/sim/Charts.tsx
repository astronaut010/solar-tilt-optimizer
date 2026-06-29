import { Card } from "@/components/ui/card";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart,
} from "recharts";

interface HourlyRow {
  hour: number;
  tilt: number;
  energy: number;
  fitness: number;
}

interface MonthlyRow {
  month: string;
  tilt: number;
  dayOfYear: number;
}

interface Props {
  sweep: { tilt: number; energy: number }[];      // E vs tilt at current hour
  hourly: HourlyRow[];                              // hourly schedule across day
  monthly: MonthlyRow[];                            // optimal tilt per month
}

const tooltipStyle = {
  backgroundColor: "oklch(0.18 0.03 250 / 95%)",
  border: "1px solid oklch(1 0 0 / 12%)",
  borderRadius: 8,
  fontSize: 11,
};

export function Charts({ sweep, hourly, monthly }: Props) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <ChartCard title="Energy vs Tilt Angle" subtitle="Fitness landscape · current hour">
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={sweep} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.6} />
                <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="oklch(1 0 0 / 6%)" />
            <XAxis dataKey="tilt" stroke="oklch(0.7 0.02 250)" fontSize={10} tickFormatter={(v) => `${v}°`} />
            <YAxis stroke="oklch(0.7 0.02 250)" fontSize={10} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v.toFixed(1)} Wh`, "E"]} labelFormatter={(l) => `β=${l}°`} />
            <Area type="monotone" dataKey="energy" stroke="var(--color-chart-1)" strokeWidth={2} fill="url(#g1)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Energy vs Time" subtitle="Optimized hourly production">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={hourly} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="oklch(1 0 0 / 6%)" />
            <XAxis dataKey="hour" stroke="oklch(0.7 0.02 250)" fontSize={10} tickFormatter={(v) => `${v}h`} />
            <YAxis stroke="oklch(0.7 0.02 250)" fontSize={10} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v.toFixed(1)} Wh`, "E"]} labelFormatter={(l) => `${l}:00`} />
            <Line type="monotone" dataKey="energy" stroke="var(--color-chart-2)" strokeWidth={2} dot={{ r: 3, fill: "var(--color-chart-2)" }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Tilt vs Month" subtitle="Optimal noon tilt across the year">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={monthly} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="oklch(1 0 0 / 6%)" />
            <XAxis dataKey="month" stroke="oklch(0.7 0.02 250)" fontSize={10} />
            <YAxis stroke="oklch(0.7 0.02 250)" fontSize={10} tickFormatter={(v) => `${v}°`} />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v: number) => [`${v.toFixed(1)}°`, "Optimal tilt"]}
              labelFormatter={(l) => `${l}`}
            />
            <Line
              type="monotone"
              dataKey="tilt"
              stroke="var(--color-chart-4)"
              strokeWidth={2}
              dot={{ r: 3, fill: "var(--color-chart-4)" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <Card className="glass-card p-4">
      <div className="mb-2">
        <div className="text-sm font-semibold text-foreground">{title}</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{subtitle}</div>
      </div>
      {children}
    </Card>
  );
}
