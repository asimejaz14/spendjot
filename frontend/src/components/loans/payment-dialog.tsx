"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Spinner } from "@/components/feedback/loaders";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/api";
import { formatCurrency, todayISO } from "@/lib/format";
import { useAddLoanPayment } from "@/lib/queries";
import type { Loan } from "@/lib/types";
import { loanPaymentSchema, type LoanPaymentValues } from "@/lib/validators";
import { LOAN_COPY } from "./copy";
import { FieldError } from "./field-error";

export function PaymentDialog({
  loan,
  open,
  onOpenChange,
}: {
  loan: Loan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{LOAN_COPY[loan.direction].payTitle(loan.person)}</DialogTitle>
          <DialogDescription>
            {formatCurrency(loan.remaining)} is left. Change the amount if it was only part of it.
          </DialogDescription>
        </DialogHeader>
        <PaymentForm loan={loan} onSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({ loan, onSuccess }: { loan: Loan; onSuccess: () => void }) {
  const copy = LOAN_COPY[loan.direction];
  const addPayment = useAddLoanPayment();
  const remaining = Number(loan.remaining);
  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors },
  } = useForm<LoanPaymentValues>({
    resolver: zodResolver(loanPaymentSchema(remaining, loan.loan_date)),
    // Paying in full is the common case, so it's one tap.
    defaultValues: { amount: String(remaining), paid_on: todayISO() },
  });

  const left = remaining - Number(watch("amount") || 0);

  const onSubmit = async (values: LoanPaymentValues) => {
    try {
      const updated = await addPayment.mutateAsync({ id: loan.id, ...values });
      toast.success(
        updated.settled_on
          ? `${copy.settled} in full.`
          : `Payment saved. ${formatCurrency(updated.remaining)} left.`,
      );
      onSuccess();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="payment-amount">Amount (₨)</Label>
          <Input
            id="payment-amount"
            type="number"
            inputMode="numeric"
            min={1}
            step="1"
            className="tnum"
            {...register("amount")}
          />
          {errors.amount && <FieldError>{errors.amount.message}</FieldError>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paid-on">Date</Label>
          <Controller
            control={control}
            name="paid_on"
            render={({ field }) => (
              <DatePicker
                id="paid-on"
                value={field.value}
                onChange={field.onChange}
                min={loan.loan_date}
                max={todayISO()}
                aria-invalid={Boolean(errors.paid_on)}
              />
            )}
          />
          {errors.paid_on && <FieldError>{errors.paid_on.message}</FieldError>}
        </div>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {left > 0 ? `${formatCurrency(left)} will still be left.` : "This settles the loan."}
      </p>

      <Button
        type="submit"
       
        size="lg"
        className="w-full"
        disabled={addPayment.isPending}
      >
        {addPayment.isPending && <Spinner className="h-4 w-4" />}
        {left > 0 ? "Save part payment" : copy.settle}
      </Button>
    </form>
  );
}
