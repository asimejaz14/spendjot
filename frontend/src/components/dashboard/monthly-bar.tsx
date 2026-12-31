"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";
import type { MonthlyPoint } from "@/lib/types";

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyPoint }>;
}

function ChartTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 text-sm shadow-pop">
      <p className="font-medium">{point.label}</p>
      <p className="tnum font-semibold text-primary">{formatCurrency(point.total)}</p>
      <p className="text-xs text-muted-foreground">
        {point.count} {point.count === 1 ? "expense" : "expenses"}
      </p>
    </div>
  );
}

/** Twelve months of spending. Clicking a bar picks that month, clicking it again clears it. */
export function MonthlyBar({
  data,
  selected,
  onSelect,
}: {
  data: MonthlyPoint[];
  /** "YYYY-MM", or "" for none. */
  selected: string;
  onSelect: (month: string) => void;
}) {
  const chartData = data.map((d) => ({ ...d, value: Number(d.total) }));

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {/* left:0 (not negative) so the Y-axis labels always stay inside the
            reserved axis width — a negative margin clipped the leading ₨ on the
            widest ticks (e.g. "₨ 220.0k"). */}
        <BarChart
          data={chartData}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          className="[&_.recharts-surface]:cursor-pointer"
          // The whole column is the target, not just the (sometimes tiny) bar.
          onClick={(state) => {
            const point = data[state?.activeTooltipIndex ?? -1];
            if (point) onSelect(point.month === selected ? "" : point.month);
          }}
        >
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickFormatter={(label: string) => label.slice(0, 3)}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
          />
          <YAxis
            tickFormatter={(v) => formatCurrencyCompact(v)}
            tickLine={false}
            axisLine={false}
            // Wide enough that the longest label ("₨ 999.9k") stays on ONE line —
            // recharts auto-wraps tick text that exceeds this width.
            width={76}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: "hsl(var(--accent))", opacity: 0.4, radius: 8 }}
          />
          <Bar
            dataKey="value"
            radius={[6, 6, 0, 0]}
            maxBarSize={48}
            animationBegin={60}
            animationDuration={600}
          >
            {chartData.map((entry) => (
              <Cell
                key={entry.month}
                className="transition-[fill] duration-200"
                fill={
                  !selected || entry.month === selected
                    ? "hsl(var(--chart-2))"
                    : "hsl(var(--chart-5))"
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
