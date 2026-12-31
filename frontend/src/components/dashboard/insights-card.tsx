"use client";

import { ArrowDownRight, ArrowUpRight, ChevronRight, Lightbulb, Receipt } from "lucide-react";
import Link from "next/link";
import { CategoryBadge } from "@/components/categories/category-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import { useInsights } from "@/lib/queries";
import { expensesHref } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";

const rowLink =
  "-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-accent/60";

export function InsightsCard({ month, linkMonth }: { month?: string; linkMonth: string }) {
  const { data, isLoading } = useInsights(month);
  const isCurrent = !month;

  if (isLoading) return <Skeleton className="h-44 rounded-2xl" />;
  if (!data) return null;

  const { delta_pct, top_mover, biggest_expense, this_month_total, last_month_total } = data;

  // Nothing meaningful to say yet.
  if (delta_pct === null && !top_mover && !biggest_expense) return null;

  const up = (delta_pct ?? 0) > 0;
  const pctLabel = delta_pct === null ? null : `${Math.abs(Math.round(delta_pct * 100))}%`;

  const moverUp = top_mover ? Number(top_mover.delta) > 0 : false;

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="h-5 w-5 text-primary" /> Insights
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {/* Month-over-month trend */}
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              pctLabel === null
                ? "bg-secondary text-secondary-foreground"
                : up
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
            )}
          >
            {up ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
          </span>
          <p className="text-sm">
            {pctLabel === null ? (
              <>Nothing to compare with yet. Next month will show the change.</>
            ) : (
              <>
                Spending is{" "}
                <span className={cn("font-semibold", up ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400")}>
                  {up ? "up" : "down"} {pctLabel}
                </span>{" "}
                vs {isCurrent ? "last month" : "the month before"}
                <span className="block text-xs text-muted-foreground">
                  {formatCurrency(this_month_total)} {isCurrent ? "this month" : data.this_month_label} ·{" "}
                  {formatCurrency(last_month_total)} {isCurrent ? "last" : "prior"}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Biggest category change */}
        {top_mover && (
          <Link
            href={expensesHref({ month: linkMonth, category: top_mover.category_id })}
            className={rowLink}
          >
            <CategoryBadge icon={top_mover.icon} className="h-9 w-9" iconClassName="h-4 w-4" />
            <p className="text-sm">
              Biggest change:{" "}
              <span className="font-semibold">{top_mover.name}</span>{" "}
              <span className={cn(moverUp ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400")}>
                {moverUp ? "up" : "down"} {formatCurrency(Math.abs(Number(top_mover.delta)))}
              </span>
              <span className="block text-xs text-muted-foreground">
                {formatCurrency(top_mover.this_month)} vs {formatCurrency(top_mover.last_month)}{" "}
                {isCurrent ? "last month" : "the month before"}
              </span>
            </p>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        )}

        {/* Biggest single expense */}
        {biggest_expense && (
          <Link
            href={expensesHref({ month: linkMonth, q: biggest_expense.name })}
            className={rowLink}
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <Receipt className="h-4 w-4" />
            </span>
            <p className="text-sm">
              Largest expense {isCurrent ? "this month" : `in ${data.this_month_label}`}:{" "}
              <span className="font-semibold">{biggest_expense.name}</span>
              <span className="block text-xs text-muted-foreground">
                {formatCurrency(biggest_expense.amount)} · {biggest_expense.category_name}
              </span>
            </p>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
