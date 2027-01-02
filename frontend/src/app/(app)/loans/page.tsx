"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, HandCoins, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { useAdd } from "@/components/add/add-provider";
import { Collapse } from "@/components/feedback/collapse";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { FadeIn, Reveal } from "@/components/feedback/motion";
import { LOAN_COPY } from "@/components/loans/copy";
import { LoanCard } from "@/components/loans/loan-card";
import { LoansDashboard } from "@/components/loans/loans-dashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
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
  const listRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const showDirection = (d: LoanDirection) =>
    router.replace(d === "lent" ? "/loans" : "/loans?tab=borrowed", { scroll: false });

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
        <LoansSkeleton />
      ) : isError || !data ? (
        <Card>
          <CardContent>
            <ErrorState message="We couldn’t load your loans." onRetry={refetch} />
          </CardContent>
        </Card>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-7 w-7" />}
          title="No loans yet"
          description="Add money you lend or borrow, and see here who owes what and when it’s due."
          action={
            <Button onClick={() => add("lent")}>
              <Plus className="h-5 w-5" /> Add a loan
            </Button>
          }
        />
      ) : (
        <>
          <LoansDashboard
            data={data}
            onSelect={(d) => {
              showDirection(d);
              listRef.current?.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
                block: "start",
              });
            }}
          />

          <Reveal className="space-y-4">
            <section ref={listRef} aria-label="Your loans" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold tracking-tight">Your loans</h2>
                <div className="w-full sm:w-72">
                  <Segmented
                    label="Which loans to show"
                    options={DIRECTIONS.map((d) => ({ value: d, label: LOAN_COPY[d].total }))}
                    value={direction}
                    onChange={showDirection}
                  />
                </div>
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
            </section>
          </Reveal>
        </>
      )}
    </div>
  );
}

function LoansSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}

function LoanGrid({ loans }: { loans: Loan[] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <AnimatePresence mode="popLayout">
        {loans.map((loan, i) => (
          <motion.div
            key={loan.id}
            layout="position"
            initial={{ opacity: 0, y: 8 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: {
                type: "spring",
                duration: 0.35,
                bounce: 0,
                delay: Math.min(i, 8) * 0.04,
              },
            }}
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
