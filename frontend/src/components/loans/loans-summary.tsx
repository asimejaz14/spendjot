"use client";

import { ArrowDownLeft, ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import { useLoans } from "@/lib/queries";
import type { LoanDirection, LoanTotals } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LOAN_COPY } from "./copy";

/** Icon, label, amount and counts for one direction: used by the page tabs and dashboard. */
export function LoanTotal({
  direction,
  totals,
}: {
  direction: LoanDirection;
  totals: LoanTotals;
}) {
  const Icon = direction === "lent" ? ArrowDownLeft : ArrowUpRight;
  return (
    <span className="flex items-center gap-3 text-left">
      <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary ring-1 ring-primary/10 sm:flex">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-muted-foreground">
          {LOAN_COPY[direction].total}
        </span>
        <span className="tnum block break-words font-display text-base font-bold sm:text-xl">
          {formatCurrency(totals.remaining)}
        </span>
        <span className="block text-xs text-muted-foreground">
          {totals.open_count} open
          {totals.overdue_count > 0 && (
            <span className="font-semibold text-rose-700 dark:text-rose-400">
              {" "}
              · {totals.overdue_count} overdue
            </span>
          )}
        </span>
      </span>
    </span>
  );
}

/** Dashboard strip; hidden while there's nothing to collect or return. */
export function LoansSummary() {
  const { data } = useLoans();
  if (!data) return null;
  const shown = (["lent", "borrowed"] as const).filter((d) => data[d].open_count > 0);
  if (shown.length === 0) return null;

  return (
    <div className={cn("grid gap-3 sm:gap-4", shown.length === 2 && "grid-cols-2")}>
      {shown.map((d) => (
        <Link
          key={d}
          href={d === "lent" ? "/loans" : "/loans?tab=borrowed"}
          className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-border bg-card p-4 shadow-soft transition-colors hover:bg-accent/60"
        >
          <LoanTotal direction={d} totals={data[d]} />
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      ))}
    </div>
  );
}
