"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Rectangle,
  type RectangleProps,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";
import type { MonthlyPoint } from "@/lib/types";

/** A month split at the budget: `within` is drawn green, `over` red on top of it. */
interface ChartPoint extends MonthlyPoint {
  within: number;
  over: number;
}

const OVER_COLOR = "#f43f5e"; // rose-500, as on the budget bars
const SPLIT_GAP = 2;

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}

function ChartTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 text-sm shadow-pop">
      <p className="font-medium">{point.label}</p>
      <p className="tnum font-semibold text-primary">{formatCurrency(point.total)}</p>
      {point.over > 0 && (
        <p className="tnum text-xs font-semibold text-rose-600 dark:text-rose-400">
          {formatCurrency(point.over)} over budget
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {point.count} {point.count === 1 ? "expense" : "expenses"}
      </p>
    </div>
  );
}

/** The green part: rounded on top unless red continues above it. */
function WithinBar({ payload, ...props }: RectangleProps & { payload?: ChartPoint }) {
  return <Rectangle {...props} radius={payload?.over ? 0 : [6, 6, 0, 0]} />;
}

/** The red part sits just above the green, with a hairline between the two. */
function OverBar({ height = 0, ...props }: RectangleProps) {
  if (height <= 0) return null;
  return <Rectangle {...props} height={Math.max(1, height - SPLIT_GAP)} radius={[6, 6, 0, 0]} />;
}

/** Twelve months of spending, red above the monthly budget. Clicking a bar picks that month, clicking it again clears it. */
export function MonthlyBar({
  data,
  budget,
  selected,
  onSelect,
}: {
  data: MonthlyPoint[];
  /** The overall monthly budget, or null when none is set. */
  budget: number | null;
  /** "YYYY-MM", or "" for none. */
  selected: string;
  onSelect: (month: string) => void;
}) {
  const chartData: ChartPoint[] = data.map((d) => {
    const total = Number(d.total);
    const within = budget === null ? total : Math.min(total, budget);
    return { ...d, within, over: total - within };
  });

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
            dataKey="within"
            stackId="month"
            shape={<WithinBar />}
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
          {/* Grows once the green part has arrived. */}
          <Bar
            dataKey="over"
            stackId="month"
            shape={<OverBar />}
            maxBarSize={48}
            animationBegin={600}
            animationDuration={300}
          >
            {chartData.map((entry) => (
              <Cell
                key={entry.month}
                className="transition-[fill-opacity] duration-200"
                fill={OVER_COLOR}
                fillOpacity={!selected || entry.month === selected ? 1 : 0.45}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
