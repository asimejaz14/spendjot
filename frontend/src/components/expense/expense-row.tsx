"use client";

import { format } from "date-fns";
import { motion, useMotionValue, useTransform } from "framer-motion";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { CategoryBadge } from "@/components/categories/category-icon";
import { getErrorMessage } from "@/lib/api";
import { formatCurrency, friendlyDay } from "@/lib/format";
import { useCreateExpense, useDeleteExpense } from "@/lib/queries";
import type { Expense } from "@/lib/types";
import { useMediaQuery } from "@/lib/use-controllable-open";
import { ExpenseDialog } from "./expense-dialog";

/** How far (px) or how fast (px/s) a swipe left has to go to delete. */
const SWIPE_DISTANCE = 110;
const SWIPE_VELOCITY = 600;

/** Tap to edit. The bin (or a swipe left on touch screens) deletes, with Undo. */
export function ExpenseRow({ expense }: { expense: Expense }) {
  const [editOpen, setEditOpen] = useState(false);
  const deleteExpense = useDeleteExpense();
  const createExpense = useCreateExpense();

  const isTouch = useMediaQuery("(pointer: coarse)");
  const x = useMotionValue(0);
  const binOpacity = useTransform(x, [-SWIPE_DISTANCE / 2, 0], [1, 0]);
  const dragged = useRef(false);

  const restore = async () => {
    try {
      await createExpense.mutateAsync({
        name: expense.name,
        amount: expense.amount,
        category_id: expense.category.id,
        description: expense.description,
        spent_at: expense.spent_at,
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const remove = async () => {
    try {
      await deleteExpense.mutateAsync(expense.id);
      toast(`Deleted ${expense.name}.`, {
        duration: 7000,
        action: { label: "Undo", onClick: restore },
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="relative overflow-hidden">
      <motion.div
        aria-hidden
        style={{ opacity: binOpacity }}
        className="absolute inset-0 flex items-center justify-end bg-destructive pr-6 text-destructive-foreground"
      >
        <Trash2 className="h-5 w-5" />
      </motion.div>

      <motion.div
        drag={isTouch ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.7, right: 0 }}
        style={{ x }}
        onPointerDown={() => {
          dragged.current = false;
        }}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={(_, info) => {
          if (info.offset.x < -SWIPE_DISTANCE || info.velocity.x < -SWIPE_VELOCITY) void remove();
        }}
        className="relative flex items-center gap-1 bg-card"
      >
        <button
          type="button"
          onClick={() => {
            if (!dragged.current) setEditOpen(true);
          }}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-accent/60 focus-visible:outline-offset-[-2px]"
        >
          <CategoryBadge icon={expense.category.icon} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words font-medium leading-snug">
              <span className="sr-only">Edit </span>
              {expense.name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {friendlyDay(expense.spent_at)}
              <span className="hidden sm:inline">
                , {format(new Date(expense.spent_at), "h:mm a")}
              </span>{" "}
              · {expense.category.name}
            </span>
          </span>
          <span className="tnum shrink-0 font-semibold">{formatCurrency(expense.amount)}</span>
        </button>
        <button
          type="button"
          aria-label={`Delete ${expense.name}`}
          title="Delete"
          onClick={remove}
          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-offset-[-2px]"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </motion.div>

      <ExpenseDialog expense={expense} open={editOpen} onOpenChange={setEditOpen} />
    </div>
  );
}
