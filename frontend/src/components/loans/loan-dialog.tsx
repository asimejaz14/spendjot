"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { useCreateLoan, useUpdateLoan } from "@/lib/queries";
import type { Loan, LoanDirection } from "@/lib/types";
import { loanSchema, type LoanValues } from "@/lib/validators";
import { LOAN_COPY } from "./copy";
import { FieldError } from "./field-error";

interface LoanDialogProps {
  loan: Loan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Edit an existing loan. New ones go through the Add dialog. */
export function LoanDialog({ loan, open, onOpenChange }: LoanDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit loan</DialogTitle>
          <DialogDescription>Update the details and save your changes.</DialogDescription>
        </DialogHeader>
        <LoanForm direction={loan.direction} loan={loan} onSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function LoanForm({
  direction,
  loan,
  onSuccess,
  onDirtyChange,
}: {
  direction: LoanDirection;
  loan?: Loan;
  onSuccess: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const copy = LOAN_COPY[direction];
  const createLoan = useCreateLoan();
  const updateLoan = useUpdateLoan();
  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors, isDirty },
  } = useForm<LoanValues>({
    resolver: zodResolver(loanSchema),
    defaultValues: {
      person: loan?.person ?? "",
      amount: loan ? String(Number(loan.amount)) : "",
      loan_date: loan?.loan_date ?? todayISO(),
      due_date: loan?.due_date ?? "",
      note: loan?.note ?? "",
    },
  });

  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);

  const onSubmit = async (values: LoanValues) => {
    const payload = { ...values, due_date: values.due_date || null, note: values.note || null };
    try {
      if (loan) {
        await updateLoan.mutateAsync({ id: loan.id, ...payload });
        toast.success("Loan updated.");
      } else {
        await createLoan.mutateAsync({ direction, ...payload });
        const page = direction === "lent" ? "/loans" : "/loans?tab=borrowed";
        if (pathname === "/loans") {
          router.replace(page, { scroll: false }); // show the side it landed on
          toast.success("Loan added.");
        } else {
          toast.success("Loan added.", {
            action: { label: "View", onClick: () => router.push(page) },
          });
        }
      }
      onSuccess();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const submitting = createLoan.isPending || updateLoan.isPending;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="person">{copy.person}</Label>
        <Input id="person" placeholder="e.g. Ali" autoFocus {...register("person")} />
        {errors.person && <FieldError>{errors.person.message}</FieldError>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="loan-amount">Amount (₨)</Label>
        <Input
          id="loan-amount"
          type="number"
          inputMode="numeric"
          min={1}
          step="1"
          placeholder="0"
          className="tnum"
          {...register("amount")}
        />
        {errors.amount && <FieldError>{errors.amount.message}</FieldError>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="loan-date">{copy.date}</Label>
          <Controller
            control={control}
            name="loan_date"
            render={({ field }) => (
              <DatePicker
                id="loan-date"
                value={field.value}
                onChange={field.onChange}
                max={todayISO()}
                aria-invalid={Boolean(errors.loan_date)}
              />
            )}
          />
          {errors.loan_date && <FieldError>{errors.loan_date.message}</FieldError>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="due-date">
            Due date <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Controller
            control={control}
            name="due_date"
            render={({ field }) => (
              <DatePicker
                id="due-date"
                value={field.value}
                onChange={field.onChange}
                min={watch("loan_date") || undefined}
                placeholder="No due date"
                clearable
                aria-invalid={Boolean(errors.due_date)}
              />
            )}
          />
          {errors.due_date && <FieldError>{errors.due_date.message}</FieldError>}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="loan-note">
          Note <span className="text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="loan-note" placeholder="Any extra detail…" rows={2} {...register("note")} />
        {errors.note && <FieldError>{errors.note.message}</FieldError>}
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
        {submitting && <Spinner className="h-4 w-4" />}
        {loan ? "Save changes" : "Add loan"}
      </Button>
    </form>
  );
}
