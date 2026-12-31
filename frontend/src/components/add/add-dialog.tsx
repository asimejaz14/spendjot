"use client";

import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BulkExpenseForm } from "@/components/expense/bulk-expense-form";
import { ExpenseForm } from "@/components/expense/expense-form";
import { AnimatedHeight } from "@/components/feedback/animated-height";
import { LoanForm } from "@/components/loans/loan-dialog";
import { LOAN_COPY } from "@/components/loans/copy";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import type { AddKind } from "./add-provider";

const KINDS: { value: AddKind; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "lent", label: "I lent" },
  { value: "borrowed", label: "I borrowed" },
];

export function AddDialog({
  open,
  onOpenChange,
  kind,
  onKindChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: AddKind;
  onKindChange: (kind: AddKind) => void;
}) {
  const [several, setSeveral] = useState(false);
  const bulk = kind === "expense" && several;
  const close = () => onOpenChange(false);

  // A stray tap outside must not throw away something half typed.
  const dirty = useRef(false);
  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  useEffect(() => {
    if (!open) return;
    setSeveral(false);
    dirty.current = false;
  }, [open]);

  const description = bulk
    ? "Type rows, paste from a spreadsheet, or import a file. Nothing is saved until you say so."
    : kind === "expense"
      ? "The date and time are already set to now."
      : LOAN_COPY[kind].addDescription;

  // Both loan kinds share a form, so what you typed survives switching between them.
  const view = bulk ? "bulk" : kind === "expense" ? "expense" : "loan";
  const direction = VIEW_ORDER.indexOf(view);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          // max-width is concrete on both sides, so CSS can glide between them.
          "transition-[max-width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          bulk && "sm:max-w-4xl",
        )}
        onInteractOutside={(e) => {
          if ((e.target as HTMLElement).closest("[data-sonner-toaster]")) {
            e.preventDefault();
          } else if (dirty.current) {
            e.preventDefault();
            toast("This isn’t saved yet.", {
              id: "unsaved",
              duration: 10_000,
              action: { label: "Discard", onClick: close },
            });
          }
        }}
      >
        <AnimatedHeight>
          <DialogHeader>
            <DialogTitle>{bulk ? "Add several expenses" : "Add"}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {!bulk && (
            <Segmented
              label="What are you adding?"
              options={KINDS}
              value={kind}
              onChange={onKindChange}
            />
          )}

          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={view}
              custom={direction}
              variants={formSlide}
              initial="enter"
              animate="center"
              exit="exit"
            >
              {view === "bulk" ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-2 mb-3 text-muted-foreground"
                    onClick={() => setSeveral(false)}
                  >
                    <ArrowLeft className="h-4 w-4" /> Just one expense
                  </Button>
                  <BulkExpenseForm onSuccess={close} onDirtyChange={onDirtyChange} />
                </>
              ) : view === "expense" ? (
                <ExpenseForm
                  onSuccess={close}
                  onDirtyChange={onDirtyChange}
                  onSeveral={() => setSeveral(true)}
                />
              ) : (
                <LoanForm
                  direction={kind === "borrowed" ? "borrowed" : "lent"}
                  onSuccess={close}
                  onDirtyChange={onDirtyChange}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </AnimatedHeight>
      </DialogContent>
    </Dialog>
  );
}

/** Left-to-right order of the views; each slides in from its own side. */
const VIEW_ORDER = ["expense", "loan", "bulk"];

const formSlide: Variants = {
  enter: (index: number) => ({ opacity: 0, x: index === 0 ? -24 : 24 }),
  center: { opacity: 1, x: 0, transition: { type: "spring", duration: 0.3, bounce: 0 } },
  exit: (index: number) => ({
    opacity: 0,
    x: index === 0 ? 24 : -24,
    transition: { duration: 0.12 },
  }),
};
