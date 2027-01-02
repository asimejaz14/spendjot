"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CategoryBadge } from "@/components/categories/category-icon";
import { Collapse } from "@/components/feedback/collapse";
import { Spinner } from "@/components/feedback/loaders";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useBudgets, useCategories, useDeleteBudget, useSetBudget } from "@/lib/queries";

/** "60000.00" -> "60000" for editing in whole rupees. */
const toInput = (amount: string) => String(Number(amount));

export function BudgetCard() {
  const { data: categories } = useCategories();
  const { data: budgets } = useBudgets();
  const setBudget = useSetBudget();
  const deleteBudget = useDeleteBudget();

  const [overall, setOverall] = useState("");
  const [byCat, setByCat] = useState<Record<number, string>>({});
  const [initial, setInitial] = useState<{ overall: string; byCat: Record<number, string> }>({
    overall: "",
    byCat: {},
  });
  const [saving, setSaving] = useState(false);
  // Open from the start where the limits sit side by side; tucked away on smaller screens.
  const [showCategories, setShowCategories] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches,
  );

  const limits = Object.values(byCat).filter((v) => v.trim()).length;
  const changed =
    overall.trim() !== initial.overall ||
    Boolean(categories?.some((c) => (byCat[c.id] ?? "").trim() !== (initial.byCat[c.id] ?? "")));

  // Seed the form from the saved budgets whenever they (re)load.
  useEffect(() => {
    if (!budgets) return;
    const o = budgets.find((b) => b.category_id === null);
    const overallVal = o ? toInput(o.amount) : "";
    const cats: Record<number, string> = {};
    for (const b of budgets) {
      if (b.category_id !== null) cats[b.category_id] = toInput(b.amount);
    }
    setOverall(overallVal);
    setByCat(cats);
    setInitial({ overall: overallVal, byCat: cats });
    if (Object.keys(cats).length) setShowCategories(true);
  }, [budgets]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const rows: { key: number | null; val: string; init: string }[] = [
      { key: null, val: overall.trim(), init: initial.overall },
      ...(categories ?? []).map((c) => ({
        key: c.id,
        val: (byCat[c.id] ?? "").trim(),
        init: initial.byCat[c.id] ?? "",
      })),
    ];

    for (const r of rows) {
      if (r.val !== "" && (!Number.isFinite(Number(r.val)) || Number(r.val) <= 0)) {
        toast.error("Budgets must be amounts greater than zero.");
        return;
      }
    }

    const ops = rows
      .filter((r) => r.val !== r.init)
      .map((r) =>
        r.val === ""
          ? deleteBudget.mutateAsync(r.key)
          : setBudget.mutateAsync({ category_id: r.key, amount: r.val }),
      );

    setSaving(true);
    try {
      await Promise.all(ops);
      toast.success("Budgets updated.");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card id="budgets" className="scroll-mt-24">
      <CardHeader>
        <CardTitle>Monthly budgets</CardTitle>
        <CardDescription>
          Set limits and track your progress on the dashboard. Leave blank for no limit.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="overall-budget">Overall monthly budget</Label>
            <div className="relative max-w-xs">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                ₨
              </span>
              <Input
                id="overall-budget"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="e.g. 80000"
                className="pl-8"
                value={overall}
                onChange={(e) => setOverall(e.target.value)}
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              aria-expanded={showCategories}
              onClick={() => setShowCategories((v) => !v)}
              className="flex w-full items-center justify-between rounded-lg py-2 text-sm font-medium"
            >
              <span>
                Limits by category{" "}
                <span className="font-normal text-muted-foreground">
                  {limits ? `(${limits} set)` : "(optional)"}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 text-muted-foreground transition-transform",
                  showCategories && "rotate-180",
                )}
              />
            </button>
            <Collapse open={showCategories}>
              <div className="mt-2 grid gap-x-8 lg:grid-cols-2 xl:grid-cols-3">
                {categories?.map((c) => (
                  <div key={c.id} className="flex items-center gap-3 border-t py-2.5">
                    <CategoryBadge icon={c.icon} className="h-8 w-8" iconClassName="h-4 w-4" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                    <div className="relative w-32 shrink-0">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        ₨
                      </span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="No limit"
                        className="h-9 pl-8 text-sm"
                        aria-label={`${c.name} monthly budget`}
                        value={byCat[c.id] ?? ""}
                        onChange={(e) => setByCat((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Collapse>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={!changed || saving}>
              {saving && <Spinner className="h-4 w-4" />}
              Save budgets
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
