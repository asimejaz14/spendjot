"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { Expense } from "@/lib/types";
import { ExpenseRow } from "./expense-row";

/** Rows fold away when deleted and unfold when added, so the rest never jumps. */
export function ExpenseList({ expenses }: { expenses: Expense[] }) {
  return (
    <div className="divide-y divide-border">
      <AnimatePresence initial={false}>
        {expenses.map((expense) => (
          <motion.div
            key={expense.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden"
          >
            <ExpenseRow expense={expense} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
