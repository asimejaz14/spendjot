"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Expense } from "@/lib/types";
import { ExpenseForm } from "./expense-form";

/** Edit an existing expense. New ones go through the Add dialog. */
export function ExpenseDialog({
  expense,
  open,
  onOpenChange,
}: {
  expense: Expense;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit expense</DialogTitle>
          <DialogDescription>Update the details and save your changes.</DialogDescription>
        </DialogHeader>
        <ExpenseForm expense={expense} onSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
