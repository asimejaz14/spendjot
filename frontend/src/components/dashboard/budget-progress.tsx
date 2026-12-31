"use client";

import { motion } from "framer-motion";
import { PiggyBank, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { CategoryBadge } from "@/components/categories/category-icon";
import { AnimatedNumber } from "@/components/feedback/animated-number";
import { Spinner } from "@/components/feedback/loaders";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { useBudgetProgress, useSetBudget } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** Brand green under 75%, amber up to 100%, rose once over. */
function barColor(pct: number): string {
  if (pct >= 1) return "bg-rose-500";
  if (pct >= 0.75) return "bg-amber-500";
  return "bg-[hsl(var(--chart-2))]";
}

function Bar({ pct, delay = 0 }: { pct: number; delay?: number }) {
  const width = Math.min(100, Math.max(0, pct * 100));
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
      {/* Fill grows once via scaleX (GPU) — no perpetual shimmer: this bar is
          data the user reads, so it shouldn't move for decoration. */}
      <motion.div
        className={cn("h-full w-full rounded-full", barColor(pct))}
        style={{ transformOrigin: "left" }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: width / 100 }}
        transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1], delay }}
      />
    </div>
  );
}

export function BudgetProgressCard({ month }: { month?: string }) {
  const { data, isLoading } = useBudgetProgress(month);
  // Past months are closed: show the result, not pacing / projections.
  const isCurrent = !month;

  if (isLoading) {
    return <Skeleton className="h-56 rounded-2xl" />;
  }
  if (!data) return null;

  const { overall, categories } = data;
  const hasOverall = overall.budget !== null;
  const hasAny = hasOverall || categories.length > 0;

  // Nothing set up yet — gentle nudge to configure budgets.
  if (!hasAny) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-primary" /> Budget
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            How much do you want to spend in a month? You&apos;ll see what&apos;s left and
            what&apos;s safe to spend each day.
          </p>
          <QuickBudget />
        </CardContent>
      </Card>
    );
  }

  const spent = Number(overall.spent);
  const budget = overall.budget ? Number(overall.budget) : 0;
  const remaining = overall.remaining ? Number(overall.remaining) : 0;
  const over = remaining < 0;
  const pct = overall.pct ?? 0;

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2">
          <PiggyBank className="h-5 w-5 text-primary" /> Budget
        </CardTitle>
        <Link
          href="/settings#budgets"
          className="relative text-sm after:absolute after:-inset-2 font-medium text-primary hover:underline"
        >
          Change
        </Link>
      </CardHeader>
      <CardContent className="space-y-5">
        {hasOverall && (
          <div className="space-y-2.5">
            <div className="flex items-end justify-between gap-2">
              <div>
                <AnimatedNumber
                  value={spent}
                  format={(v) => formatCurrency(v)}
                  className="tnum block text-2xl font-bold tracking-tight"
                />
                <p className="text-xs text-muted-foreground">
                  of {formatCurrency(budget)} {isCurrent ? "this month" : "budget"}
                </p>
              </div>
              {isCurrent && overall.on_track !== null && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    overall.on_track
                      ? "bg-brand-soft text-primary"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-400",
                  )}
                >
                  {overall.on_track ? "On track" : "Over pace"}
                </span>
              )}
            </div>

            <Bar pct={pct} />

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
              <span
                className={cn(
                  "tnum font-medium",
                  over ? "text-rose-600 dark:text-rose-400" : "text-foreground",
                )}
              >
                {over
                  ? `${formatCurrency(Math.abs(remaining))} over budget`
                  : `${formatCurrency(remaining)} left`}
              </span>
              {isCurrent && overall.safe_per_day && !over && (
                <span className="tnum text-muted-foreground">
                  Safe to spend:{" "}
                  <span className="font-semibold text-foreground">
                    {formatCurrency(overall.safe_per_day)}/day
                  </span>{" "}
                  for {data.days_left} {data.days_left === 1 ? "day" : "days"}
                </span>
              )}
            </div>

            {isCurrent && (
              <p className="flex gap-1.5 text-xs text-muted-foreground">
                <TrendingUp className="mt-px h-3.5 w-3.5 shrink-0" />
                <span>
                  At this rate you&apos;ll spend about{" "}
                  <span className="tnum font-medium text-foreground">
                    {formatCurrency(overall.projected_month_end)}
                  </span>{" "}
                  by month end
                </span>
              </p>
            )}
          </div>
        )}

        {categories.length > 0 && (
          <div className="space-y-3.5">
            {hasOverall && <div className="border-t border-border" />}
            {categories.map((c) => {
              const cSpent = Number(c.spent);
              const cBudget = Number(c.budget);
              const cOver = Number(c.remaining) < 0;
              return (
                <div key={c.category_id} className="space-y-1.5">
                  <div className="flex items-center gap-3">
                    <CategoryBadge
                      icon={c.icon ?? "misc"}
                      className="h-8 w-8"
                      iconClassName="h-4 w-4"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{c.name}</span>
                        <span
                          className={cn(
                            "tnum shrink-0 text-xs",
                            cOver ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground",
                          )}
                        >
                          {formatCurrency(cSpent)} / {formatCurrency(cBudget)}
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <Bar pct={c.pct} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Set the overall budget right here instead of going to Settings for one number. */
function QuickBudget() {
  const setBudget = useSetBudget();
  const [amount, setAmount] = useState("");
  const valid = Number(amount) > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    try {
      await setBudget.mutateAsync({ category_id: null, amount });
      toast.success(`Monthly budget set to ${formatCurrency(amount)}.`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="flex gap-2">
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          aria-label="Monthly budget in rupees"
          placeholder="₨ e.g. 80000"
          className="tnum max-w-56"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Button type="submit" disabled={!valid || setBudget.isPending}>
          {setBudget.isPending && <Spinner className="h-4 w-4" />}
          Set budget
        </Button>
      </div>
      <Link
        href="/settings#budgets"
        className="inline-block text-sm font-medium text-primary hover:underline"
      >
        Or set limits by category
      </Link>
    </form>
  );
}
