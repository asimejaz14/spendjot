"use client";

import { motion } from "framer-motion";
import { Check, ChevronDown, MoreVertical, Pencil, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AnimatedNumber } from "@/components/feedback/animated-number";
import { Collapse } from "@/components/feedback/collapse";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getErrorMessage } from "@/lib/api";
import { dueLabel, formatCurrency, formatDay } from "@/lib/format";
import { useDeleteLoan, useDeleteLoanPayment } from "@/lib/queries";
import type { Loan, LoanPayment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LOAN_COPY } from "./copy";
import { LoanDialog } from "./loan-dialog";
import { PaymentDialog } from "./payment-dialog";

export function LoanCard({ loan }: { loan: Loan }) {
  const copy = LOAN_COPY[loan.direction];
  const [payOpen, setPayOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [undoing, setUndoing] = useState<LoanPayment | null>(null);
  const deleteLoan = useDeleteLoan();
  const deletePayment = useDeleteLoanPayment();

  const settled = loan.settled_on !== null;
  const partlyPaid = !settled && loan.payments.length > 0;

  const handleDelete = async () => {
    try {
      await deleteLoan.mutateAsync(loan.id);
      toast.success("Loan deleted.");
      setDeleteOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleUndo = async () => {
    if (!undoing) return;
    try {
      await deletePayment.mutateAsync({ id: loan.id, paymentId: undoing.id });
      toast.success("Payment removed.");
      setUndoing(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Card className="flex h-full flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{loan.person}</p>
          <p className="text-xs text-muted-foreground">
            {copy.dateVerb} {formatDay(loan.loan_date)}
          </p>
        </div>
        <div className="text-right">
          <AnimatedNumber
            value={Number(settled ? loan.amount : loan.remaining)}
            format={(v) => formatCurrency(v)}
            className="tnum block font-display text-lg font-bold"
          />
          {partlyPaid && (
            <p className="tnum text-xs text-muted-foreground">
              left of {formatCurrency(loan.amount)}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Options for ${loan.person}`}
              className="-mr-2 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setDeleteOpen(true)}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {loan.note && (
        <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{loan.note}</p>
      )}

      {partlyPaid && (
        <div
          role="progressbar"
          aria-label={`Amount ${copy.repaid}`}
          aria-valuenow={Math.round((Number(loan.repaid) / Number(loan.amount)) * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 overflow-hidden rounded-full bg-secondary"
        >
          <motion.div
            className="h-full w-full rounded-full bg-[hsl(var(--chart-2))]"
            style={{ transformOrigin: "left" }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: Number(loan.repaid) / Number(loan.amount) }}
            transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
          />
        </div>
      )}

      <div className="mt-auto flex min-h-9 flex-wrap items-center justify-between gap-2">
        {settled ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-primary">
            <Check className="h-3.5 w-3.5" /> {copy.settled} {formatDay(loan.settled_on!)}
          </span>
        ) : loan.due_date ? (
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              loan.is_overdue
                ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                : "bg-secondary text-secondary-foreground",
            )}
          >
            {dueLabel(loan.due_date)}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">No due date</span>
        )}
        {!settled && (
          <Button size="sm" variant="secondary" onClick={() => setPayOpen(true)}>
            <Check className="h-4 w-4" /> {copy.pay}
          </Button>
        )}
      </div>

      {loan.payments.length > 0 && (
        <div className="border-t border-border pt-3">
          <button
            type="button"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {loan.payments.length} {loan.payments.length === 1 ? "payment" : "payments"}
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", historyOpen && "rotate-180")}
            />
          </button>
          <Collapse open={historyOpen}>
            <ul className="mt-2 space-y-1">
              {loan.payments.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 text-muted-foreground">{formatDay(p.paid_on)}</span>
                  <span className="tnum font-medium">{formatCurrency(p.amount)}</span>
                  <button
                    type="button"
                    aria-label={`Undo payment of ${formatCurrency(p.amount)}`}
                    onClick={() => setUndoing(p)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </Collapse>
        </div>
      )}

      <PaymentDialog loan={loan} open={payOpen} onOpenChange={setPayOpen} />
      <LoanDialog loan={loan} open={editOpen} onOpenChange={setEditOpen} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this loan?"
        description={`The loan with ${loan.person} and its payments will be permanently removed.`}
        confirmLabel="Delete"
        destructive
        loading={deleteLoan.isPending}
        onConfirm={handleDelete}
      />
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(open) => !open && setUndoing(null)}
        title="Undo this payment?"
        description="It will be removed, and the amount will be added back to what's left."
        confirmLabel="Undo payment"
        loading={deletePayment.isPending}
        onConfirm={handleUndo}
      />
    </Card>
  );
}
