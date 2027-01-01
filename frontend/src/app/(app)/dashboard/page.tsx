"use client";

import { format, subMonths } from "date-fns";
import { Plus, WalletMinimal } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { useAdd } from "@/components/add/add-provider";
import { BudgetProgressCard } from "@/components/dashboard/budget-progress";
import { CategoryDonut } from "@/components/dashboard/category-donut";
import { InsightsCard } from "@/components/dashboard/insights-card";
import { DailyLine } from "@/components/dashboard/daily-line";
import { CURRENT_MONTH, MonthFilter } from "@/components/dashboard/month-filter";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { ExpenseList } from "@/components/expense/expense-list";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { FadeIn, Reveal } from "@/components/feedback/motion";
import { LoansSummary } from "@/components/loans/loans-summary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-context";
import { useDailySeries, useDashboardSummary } from "@/lib/queries";
import { expensesHref, useUrlState } from "@/lib/use-url-state";

export default function DashboardPage() {
  // useSearchParams needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  const { user } = useAuth();
  const add = useAdd();
  const url = useUrlState();
  const now = new Date();
  const thisMonth = format(now, "yyyy-MM");
  // A month that has just begun has little to show, so a demo opens on the last full one.
  const openingMonth =
    user?.is_demo && now.getDate() < 10 ? format(subMonths(now, 1), "yyyy-MM") : thisMonth;
  const picked = url.get("month") || openingMonth;
  const month = picked !== thisMonth ? picked : undefined;
  const isCurrent = month === undefined;
  // The same month, spelled out for links into the Expenses page.
  const linkMonth = month ?? thisMonth;
  const summaryQuery = useDashboardSummary(month);
  const dailyQuery = useDailySeries(month);
  // Dim (don't blank) the page while a newly picked month loads.
  const switching = summaryQuery.isPlaceholderData;

  const firstName = user?.display_name?.split(" ")[0];
  const greeting = getGreeting();

  return (
    <div className="space-y-6">
      <FadeIn>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {firstName ? (
                <>
                  {greeting}, {firstName}
                </>
              ) : (
                "Dashboard"
              )}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isCurrent
                ? "Here’s your spending at a glance."
                : `Looking back at ${summaryQuery.data?.month_label ?? "a past month"}.`}
            </p>
          </div>
          <MonthFilter
            value={month ?? CURRENT_MONTH}
            onChange={(v) => {
              const next = v === CURRENT_MONTH ? thisMonth : v;
              url.set({ month: next === openingMonth ? "" : next });
            }}
            className="w-full sm:w-auto"
          />
        </header>
      </FadeIn>

      {/* What's owed right now, so it only belongs on the current month. */}
      {isCurrent && <LoansSummary />}

      {summaryQuery.isLoading ? (
        <DashboardSkeleton />
      ) : summaryQuery.isError ? (
        <Card>
          <CardContent>
            <ErrorState
              message="We couldn’t load your dashboard."
              onRetry={() => {
                void summaryQuery.refetch();
                void dailyQuery.refetch();
              }}
            />
          </CardContent>
        </Card>
      ) : summaryQuery.data && summaryQuery.data.expense_count === 0 ? (
        <EmptyState
          icon={<WalletMinimal className="h-7 w-7" />}
          title={
            isCurrent
              ? "No expenses yet this month"
              : `No expenses in ${summaryQuery.data.month_label}`
          }
          description={
            isCurrent
              ? "Add your first expense to start seeing where your money goes."
              : "Pick another month, or add an expense dated in this one."
          }
          action={
            <Button onClick={() => add("expense")}>
              <Plus className="h-5 w-5" /> Add an expense
            </Button>
          }
        />
      ) : summaryQuery.data ? (
        <div
          className={`space-y-6 transition-opacity duration-200 ${switching ? "opacity-60" : ""}`}
          aria-busy={switching}
        >
          <SummaryCards summary={summaryQuery.data} isCurrent={isCurrent} month={linkMonth} />

          <Reveal className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0">
              <BudgetProgressCard month={month} />
            </div>
            <div className="min-w-0">
              <InsightsCard month={month} linkMonth={linkMonth} />
            </div>
          </Reveal>

          <div className="grid gap-4 lg:grid-cols-2">
            <Reveal className="min-w-0">
              <Card className="h-full overflow-hidden">
                <CardHeader>
                  <CardTitle>Where your money went</CardTitle>
                </CardHeader>
                <CardContent>
                  {summaryQuery.data.by_category.length > 0 ? (
                    <CategoryDonut data={summaryQuery.data.by_category} month={linkMonth} />
                  ) : (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      No category data yet.
                    </p>
                  )}
                </CardContent>
              </Card>
            </Reveal>

            <Reveal delay={0.05} className="min-w-0">
              <Card className="h-full overflow-hidden">
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <CardTitle>Recent expenses</CardTitle>
                  <Link
                    href={expensesHref({ month: linkMonth })}
                    className="relative text-sm after:absolute after:-inset-2 font-medium text-primary hover:underline"
                  >
                    See all {summaryQuery.data.expense_count}
                  </Link>
                </CardHeader>
                <CardContent>
                  {summaryQuery.data.recent.length > 0 ? (
                    <ExpenseList
                      key={summaryQuery.data.month_label}
                      expenses={summaryQuery.data.recent}
                    />
                  ) : (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Nothing here yet.
                    </p>
                  )}
                </CardContent>
              </Card>
            </Reveal>
          </div>

          <Reveal>
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Daily spending</CardTitle>
                <span className="text-xs text-muted-foreground">
                  {dailyQuery.data?.month_label ?? "This month"}
                </span>
              </CardHeader>
              <CardContent>
                {dailyQuery.isLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : dailyQuery.data ? (
                  <DailyLine data={dailyQuery.data.points} />
                ) : null}
              </CardContent>
            </Card>
          </Reveal>
        </div>
      ) : null}
    </div>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
