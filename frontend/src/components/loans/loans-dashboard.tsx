"use client";

import { format, parseISO, startOfMonth, subMonths } from "date-fns";
import { motion } from "framer-motion";
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Check } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber } from "@/components/feedback/animated-number";
import { Reveal, StaggerItem, StaggerList } from "@/components/feedback/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { dueLabel, formatCurrency, formatCurrencyCompact } from "@/lib/format";
import type { Loan, LoanDirection, LoanList } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LOAN_COPY } from "./copy";
import { PaymentDialog } from "./payment-dialog";

const DIRECTIONS: LoanDirection[] = ["lent", "borrowed"];
const BAR_COLOR: Record<LoanDirection, string> = {
  lent: "hsl(var(--chart-2))",
  borrowed: "hsl(var(--chart-4))",
};
const CHART_MONTHS = 6;
const DUE_ROWS = 5;

const sum = (values: string[]) => values.reduce((total, v) => total + Number(v), 0);

/** Where you stand, what's due next and how much has been paid back. */
export function LoansDashboard({
  data,
  onSelect,
}: {
  data: LoanList;
  /** Shows one direction's loans in the list below. */
  onSelect: (direction: LoanDirection) => void;
}) {
  return (
    <div className="space-y-6">
      <LoanStats data={data} onSelect={onSelect} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Reveal className="min-w-0">
          <DueNext loans={data.items} />
        </Reveal>
        <Reveal delay={0.05} className="min-w-0">
          <PaidBack loans={data.items} />
        </Reveal>
      </div>
    </div>
  );
}

function LoanStats({
  data,
  onSelect,
}: {
  data: LoanList;
  onSelect: (direction: LoanDirection) => void;
}) {
  const net = Number(data.lent.remaining) - Number(data.borrowed.remaining);
  const overdue = data.items.filter((l) => l.is_overdue);

  return (
    <StaggerList className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StaggerItem className="col-span-2 lg:col-span-1">
        <div className="flex h-full flex-col justify-between gap-3 rounded-2xl bg-brand p-5 text-white">
          <p className="text-sm font-medium text-white/85">
            {net < 0 ? "You owe overall" : "Owed to you overall"}
          </p>
          <div>
            <AnimatedNumber
              value={Math.abs(net)}
              format={(v) => formatCurrency(v)}
              className="tnum block font-display text-[2rem] font-bold leading-tight lg:text-xl 2xl:text-2xl"
            />
            <p className="mt-1 text-xs text-white/80">
              {net === 0 ? "Nothing either way" : "To collect minus to return"}
            </p>
          </div>
        </div>
      </StaggerItem>

      {DIRECTIONS.map((d) => (
        <StaggerItem key={d}>
          <button
            type="button"
            onClick={() => onSelect(d)}
            className="block h-full w-full rounded-2xl text-left"
          >
            <Stat
              icon={d === "lent" ? ArrowDownLeft : ArrowUpRight}
              label={LOAN_COPY[d].total}
              value={Number(data[d].remaining)}
              hint={`${data[d].open_count} open`}
              className="transition-colors hover:border-primary/40 hover:bg-accent/40"
            />
          </button>
        </StaggerItem>
      ))}

      <StaggerItem className="col-span-2 lg:col-span-1">
        <Stat
          icon={AlertCircle}
          label="Overdue"
          value={sum(overdue.map((l) => l.remaining))}
          hint={
            overdue.length === 0
              ? "Nothing is late"
              : `${overdue.length} ${overdue.length === 1 ? "loan" : "loans"}`
          }
          alert={overdue.length > 0}
        />
      </StaggerItem>
    </StaggerList>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  alert = false,
  className,
}: {
  icon: typeof Check;
  label: string;
  value: number;
  hint: string;
  alert?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn("flex h-full flex-col p-4 sm:p-5", className)}>
      <span className="flex items-center gap-2 text-muted-foreground">
        <Icon className={cn("h-[18px] w-[18px]", alert && "text-rose-600 dark:text-rose-400")} />
        <span className="min-w-0 truncate text-sm font-medium">{label}</span>
      </span>
      <AnimatedNumber
        value={value}
        format={(v) => formatCurrency(v)}
        className={cn(
          "tnum mt-3 font-display text-xl font-bold sm:text-2xl lg:text-xl 2xl:text-2xl",
          alert && "text-rose-600 dark:text-rose-400",
        )}
      />
      <span className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</span>
    </Card>
  );
}

/** Open loans in both directions, soonest (or latest) first, payable right here. */
function DueNext({ loans }: { loans: Loan[] }) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const paying = loans.find((l) => l.id === payingId && l.settled_on === null);
  const open = loans
    .filter((l) => l.settled_on === null)
    // No due date goes last.
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Due next</CardTitle>
      </CardHeader>
      <CardContent>
        {open.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nothing to collect or return.
          </p>
        ) : (
          <StaggerList className="divide-y divide-border">
            {open.slice(0, DUE_ROWS).map((loan) => (
              <StaggerItem key={loan.id} className="flex items-center gap-3 py-3 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{loan.person}</p>
                  <p
                    className={cn(
                      "truncate text-xs",
                      loan.is_overdue
                        ? "font-semibold text-rose-600 dark:text-rose-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {loan.due_date ? dueLabel(loan.due_date) : "No due date"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tnum text-sm font-semibold">{formatCurrency(loan.remaining)}</p>
                  <p className="text-xs text-muted-foreground">
                    {loan.direction === "lent" ? "owes you" : "you owe"}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-10 w-10 shrink-0"
                  aria-label={`${LOAN_COPY[loan.direction].pay}: ${loan.person}`}
                  title={LOAN_COPY[loan.direction].pay}
                  onClick={() => setPayingId(loan.id)}
                >
                  <Check className="h-4 w-4" />
                </Button>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </CardContent>
      {paying && <PaymentDialog loan={paying} open onOpenChange={(o) => !o && setPayingId(null)} />}
    </Card>
  );
}

/** How much of everything lent and borrowed has come back, then month by month. */
function PaidBack({ loans }: { loans: Loan[] }) {
  const thisMonth = startOfMonth(new Date());
  const months = Array.from({ length: CHART_MONTHS }, (_, i) => {
    const date = subMonths(thisMonth, CHART_MONTHS - 1 - i);
    const key = format(date, "yyyy-MM");
    const paid = (d: LoanDirection) =>
      sum(
        loans
          .filter((l) => l.direction === d)
          .flatMap((l) => l.payments)
          .filter((p) => p.paid_on.startsWith(key))
          .map((p) => p.amount),
      );
    return { month: key, lent: paid("lent"), borrowed: paid("borrowed") };
  });
  const hasPayments = months.some((m) => m.lent > 0 || m.borrowed > 0);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Paid back so far</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {DIRECTIONS.map((d, i) => {
          const side = loans.filter((l) => l.direction === d);
          const total = sum(side.map((l) => l.amount));
          const repaid = sum(side.map((l) => l.repaid));
          const pct = total > 0 ? repaid / total : 0;
          return (
            <div key={d}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">{LOAN_COPY[d].settled}</span>
                <span className="tnum text-xs text-muted-foreground">
                  <span className="text-sm font-semibold text-foreground">
                    {formatCurrency(repaid)}
                  </span>{" "}
                  of {formatCurrency(total)} {d}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={LOAN_COPY[d].settled}
                aria-valuenow={Math.round(pct * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary"
              >
                <motion.div
                  className="h-full w-full rounded-full"
                  style={{ backgroundColor: BAR_COLOR[d], transformOrigin: "left" }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: pct }}
                  transition={{ duration: 0.8, ease: [0.23, 1, 0.32, 1], delay: 0.15 + i * 0.05 }}
                />
              </div>
            </div>
          );
        })}

        {hasPayments && (
          <div className="border-t border-border pt-4">
            <p className="mb-3 text-sm text-muted-foreground">Payments in the last 6 months</p>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid
                    vertical={false}
                    stroke="hsl(var(--border))"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(m: string) => format(parseISO(`${m}-01`), "MMM")}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCurrencyCompact(v)}
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <Tooltip
                    content={<PaymentsTooltip />}
                    cursor={{ fill: "hsl(var(--accent))", opacity: 0.4 }}
                  />
                  {DIRECTIONS.map((d) => (
                    <Bar
                      key={d}
                      dataKey={d}
                      fill={BAR_COLOR[d]}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                      animationBegin={60}
                      animationDuration={600}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface PaymentsTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: { month: string } & Record<LoanDirection, number> }>;
}

function PaymentsTooltip({ active, payload }: PaymentsTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 text-sm shadow-pop">
      <p className="font-medium">{format(parseISO(`${point.month}-01`), "MMMM yyyy")}</p>
      {DIRECTIONS.map((d) => (
        <p key={d} className="tnum flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: BAR_COLOR[d] }} />
          {LOAN_COPY[d].settled} {formatCurrency(point[d])}
        </p>
      ))}
    </div>
  );
}
