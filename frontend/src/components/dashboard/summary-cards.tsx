"use client";

import { CalendarDays, ChevronRight, Receipt, TrendingUp } from "lucide-react";
import Link from "next/link";
import { CategoryIcon } from "@/components/categories/category-icon";
import { Card } from "@/components/ui/card";
import { AnimatedNumber } from "@/components/feedback/animated-number";
import { StaggerItem, StaggerList } from "@/components/feedback/motion";
import { formatCurrency } from "@/lib/format";
import type { DashboardSummary } from "@/lib/types";
import { expensesHref } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";

export function SummaryCards({
  summary,
  isCurrent,
  month,
}: {
  summary: DashboardSummary;
  isCurrent: boolean;
  /** "YYYY-MM", for links into the Expenses page. */
  month: string;
}) {
  const period = isCurrent ? "this month" : "that month";
  const total = formatCurrency(summary.month_total);
  return (
    <StaggerList className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StaggerItem className="col-span-2 lg:col-span-1">
        <div className="flex h-full flex-col justify-between gap-3 rounded-2xl bg-brand p-5 text-white">
          <p className="text-sm font-medium text-white/85">
            {isCurrent ? "Spent this month" : "Spent"}
          </p>
          <div>
            <AnimatedNumber
              value={Number(summary.month_total)}
              format={(v) => formatCurrency(v)}
              className={cn(
                "tnum block font-display text-[2rem] font-bold leading-tight",
                // The card is a quarter of the row here, so long totals step down.
                total.length > 7 && "lg:text-2xl 2xl:text-[2rem]",
                total.length > 10 && "lg:text-xl 2xl:text-2xl",
              )}
            />
            <p className="mt-1 text-xs text-white/80">{summary.month_label}</p>
          </div>
        </div>
      </StaggerItem>

      <StaggerItem>
        <StatCard
          icon={<Receipt className="h-[18px] w-[18px]" />}
          label="Expenses"
          value={summary.expense_count}
          format={String}
          hint={period}
          href={expensesHref({ month })}
        />
      </StaggerItem>

      <StaggerItem>
        <StatCard
          icon={<TrendingUp className="h-[18px] w-[18px]" />}
          label="Daily average"
          value={Number(summary.daily_average)}
          hint="per day"
        />
      </StaggerItem>

      <StaggerItem className="col-span-2 lg:col-span-1">
        {summary.top_category ? (
          <StatCard
            icon={<CategoryIcon icon={summary.top_category.icon} className="h-[18px] w-[18px]" />}
            label="Top category"
            value={Number(summary.top_category.total)}
            hint={summary.top_category.name}
            href={expensesHref({ month, category: summary.top_category.category_id })}
          />
        ) : (
          <StatCard
            icon={<CalendarDays className="h-[18px] w-[18px]" />}
            label="Top category"
            value={0}
            hint="No spending yet"
          />
        )}
      </StaggerItem>
    </StaggerList>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
  href,
  format = (v) => formatCurrency(v),
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
  /** Where the figure comes from. Only cards that go somewhere react to hover. */
  href?: string;
  format?: (value: number) => string;
}) {
  const card = (
    <Card
      className={cn(
        "flex h-full flex-col p-4 sm:p-5",
        href && "transition-colors hover:border-primary/40 hover:bg-accent/40",
      )}
    >
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="min-w-0 truncate text-sm font-medium">{label}</span>
        {href && <ChevronRight className="ml-auto h-4 w-4 shrink-0" />}
      </div>
      <AnimatedNumber
        value={value}
        format={format}
        className="tnum mt-3 font-display text-xl font-bold sm:text-2xl lg:text-xl 2xl:text-2xl"
      />
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-2xl">
      {card}
    </Link>
  ) : (
    card
  );
}
