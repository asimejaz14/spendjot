"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, HandCoins, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useAdd } from "@/components/add/add-provider";
import { Collapse } from "@/components/feedback/collapse";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { FadeIn } from "@/components/feedback/motion";
import { LOAN_COPY } from "@/components/loans/copy";
import { LoanCard } from "@/components/loans/loan-card";
import { LoanTotal } from "@/components/loans/loans-summary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLoans } from "@/lib/queries";
import type { Loan, LoanDirection } from "@/lib/types";
import { cn } from "@/lib/utils";

const DIRECTIONS: LoanDirection[] = ["lent", "borrowed"];

export default function LoansPage() {
  // useSearchParams needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <Loans />
    </Suspense>
  );
}

function Loans() {
  const router = useRouter();
  const direction: LoanDirection =
    useSearchParams().get("tab") === "borrowed" ? "borrowed" : "lent";
  const copy = LOAN_COPY[direction];
  const { data, isLoading, isError, refetch } = useLoans();
  const add = useAdd();
  const [showSettled, setShowSettled] = useState(false);

  const loans = data?.items.filter((l) => l.direction === direction) ?? [];
  const open = loans.filter((l) => l.settled_on === null);
  const settled = loans.filter((l) => l.settled_on !== null);

  return (
    <div className="space-y-6">
      <FadeIn>
        <header>
          <h1 className="font-display text-2xl font-bold tracking-tight">Loans</h1>
          <p className="text-sm text-muted-foreground">
            Money you lent or borrowed. It doesn&apos;t count as spending.
          </p>
        </header>
      </FadeIn>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : isError || !data ? (
        <Card>
          <CardContent>
            <ErrorState message="We couldn’t load your loans." onRetry={refetch} />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {DIRECTIONS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === direction}
                onClick={() =>
                  router.replace(d === "lent" ? "/loans" : "/loans?tab=borrowed", {
                    scroll: false,
                  })
                }
                className={cn(
                  "min-w-0 rounded-2xl border bg-card p-4 shadow-soft transition-colors",
                  d === direction
                    ? "border-primary ring-1 ring-primary"
                    : "border-border hover:bg-accent/60",
                )}
              >
                <LoanTotal direction={d} totals={data[d]} />
              </button>
            ))}
          </div>

          {open.length > 0 ? (
            <LoanGrid loans={open} />
          ) : (
            <EmptyState
              icon={<HandCoins className="h-7 w-7" />}
              title={copy.emptyTitle}
              description={copy.emptyDescription}
              action={
                <Button onClick={() => add(direction)}>
                  <Plus className="h-5 w-5" /> Add
                </Button>
              }
            />
          )}

          {settled.length > 0 && (
            <section>
              <button
                type="button"
                aria-expanded={showSettled}
                onClick={() => setShowSettled((v) => !v)}
                className="flex items-center gap-2 rounded-md text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                {copy.settled} ({settled.length})
                <ChevronDown
                  className={cn("h-4 w-4 transition-transform", showSettled && "rotate-180")}
                />
              </button>
              <Collapse open={showSettled}>
                <div className="pt-4">
                  <LoanGrid loans={settled} />
                </div>
              </Collapse>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function LoanGrid({ loans }: { loans: Loan[] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <AnimatePresence initial={false} mode="popLayout">
        {loans.map((loan) => (
          <motion.div
            key={loan.id}
            layout="position"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
            transition={{ type: "spring", duration: 0.35, bounce: 0 }}
          >
            <LoanCard loan={loan} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
