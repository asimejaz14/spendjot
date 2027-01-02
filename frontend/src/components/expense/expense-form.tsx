"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CategoryIcon } from "@/components/categories/category-icon";
import { Spinner } from "@/components/feedback/loaders";
import { getErrorMessage } from "@/lib/api";
import { formatCurrency, toDateTimeLocal } from "@/lib/format";
import { useCategories, useCreateExpense, useParseExpense, useUpdateExpense } from "@/lib/queries";
import type { Expense } from "@/lib/types";
import { expenseSchema, type ExpenseValues } from "@/lib/validators";

interface ExpenseFormProps {
  expense?: Expense;
  onSuccess: () => void;
  /** Tells the dialog whether closing it would lose something. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Switches to entering several at once. */
  onSeveral?: () => void;
}

export function ExpenseForm({ expense, onSuccess, onDirtyChange, onSeveral }: ExpenseFormProps) {
  const { data: categories, isLoading: loadingCategories } = useCategories();
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();
  const isEdit = Boolean(expense);

  const guessCategory = useParseExpense();

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm<ExpenseValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      name: expense?.name ?? "",
      amount: expense?.amount ?? "",
      category_id: expense?.category.id ?? (undefined as unknown as number),
      description: expense?.description ?? "",
      spent_at: expense ? toDateTimeLocal(new Date(expense.spent_at)) : toDateTimeLocal(new Date()),
    },
  });

  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);

  // Most names already say the category ("petrol", "netflix"), so save a step.
  const nameField = register("name");
  const suggestCategory = async () => {
    const name = getValues("name").trim();
    if (isEdit || !name || getValues("category_id")) return;
    const draft = await guessCategory.mutateAsync(name).catch(() => null);
    const match = categories?.find((c) => c.id === draft?.category_id);
    // "misc" only means nothing matched: leave that for the user to choose.
    if (match && match.slug !== "misc" && !getValues("category_id")) {
      setValue("category_id", match.id, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: ExpenseValues) => {
    const payload = {
      name: values.name.trim(),
      amount: String(values.amount),
      category_id: Number(values.category_id),
      description: values.description?.trim() || null,
      spent_at: new Date(values.spent_at).toISOString(),
    };
    try {
      if (isEdit && expense) {
        await updateExpense.mutateAsync({ id: expense.id, ...payload });
        toast.success("Expense updated.");
      } else {
        await createExpense.mutateAsync(payload);
        toast.success(`Added ${payload.name}, ${formatCurrency(payload.amount)}.`);
      }
      onSuccess();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const submitting = createExpense.isPending || updateExpense.isPending;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="name">What did you spend on?</Label>
          {onSeveral && (
            <button
              type="button"
              onClick={onSeveral}
              className="relative shrink-0 text-sm font-medium text-primary after:absolute after:-inset-2 hover:underline"
            >
              Add several or import
            </button>
          )}
        </div>
        <Input
          id="name"
          placeholder="e.g. Lunch at Kolachi"
          autoFocus
          autoComplete="off"
          {...nameField}
          onBlur={(e) => {
            void nameField.onBlur(e);
            void suggestCategory();
          }}
        />
        {errors.name && <FieldError>{errors.name.message}</FieldError>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount (₨)</Label>
          <Input
            id="amount"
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

        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <Controller
            control={control}
            name="category_id"
            render={({ field }) => (
              <Select
                value={field.value ? String(field.value) : undefined}
                onValueChange={(v) => field.onChange(Number(v))}
                disabled={loadingCategories}
              >
                <SelectTrigger id="category">
                  <SelectValue placeholder={loadingCategories ? "Loading…" : "Choose"} />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      <span className="flex items-center gap-2">
                        <CategoryIcon icon={c.icon} className="h-4 w-4" />
                        {c.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.category_id && <FieldError>{errors.category_id.message}</FieldError>}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="spent_at">When?</Label>
        {/* Animated date picker + native time field; stored as "yyyy-MM-ddTHH:mm". */}
        <Controller
          control={control}
          name="spent_at"
          render={({ field }) => {
            const [datePart = "", timePart = "12:00"] = (field.value ?? "").split("T");
            return (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <DatePicker
                  id="spent_at"
                  value={datePart}
                  onChange={(d) => field.onChange(d ? `${d}T${timePart}` : "")}
                />
                <Input
                  type="time"
                  aria-label="Time"
                  className="tnum w-[7.5rem]"
                  value={timePart}
                  onChange={(e) => field.onChange(`${datePart}T${e.target.value || "00:00"}`)}
                  onBlur={field.onBlur}
                />
              </div>
            );
          }}
        />
        {errors.spent_at && <FieldError>{errors.spent_at.message}</FieldError>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">
          Note <span className="text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="description"
          placeholder="Any extra detail…"
          rows={2}
          {...register("description")}
        />
        {errors.description && <FieldError>{errors.description.message}</FieldError>}
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
        {submitting && <Spinner className="h-4 w-4" />}
        {isEdit ? "Save changes" : "Add expense"}
      </Button>
    </form>
  );
}

function FieldError({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium text-destructive">{children}</p>;
}
