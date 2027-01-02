"use client";

import { endOfMonth, format, parseISO, subMonths } from "date-fns";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAdd } from "@/components/add/add-provider";
import { MonthlyBar } from "@/components/dashboard/monthly-bar";
import { ExpenseList } from "@/components/expense/expense-list";
import { Collapse } from "@/components/feedback/collapse";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { FadeIn } from "@/components/feedback/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getErrorMessage } from "@/lib/api";
import { downloadExpensesExport, type ExportFormat } from "@/lib/export";
import { formatCurrency } from "@/lib/format";
import {
  useBudgets,
  useCategories,
  useExpenses,
  useMonthlySeries,
  type ExpenseQueryParams,
} from "@/lib/queries";
import { useUrlState } from "@/lib/use-url-state";

const PAGE_SIZE = 10;
/** How many months back the period picker offers. */
const MONTHS_BACK = 24;

/** Page numbers to render, with "…" gaps for long ranges (e.g. 1 … 4 5 6 … 20). */
function getPageItems(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items: (number | "ellipsis")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) items.push("ellipsis");
  for (let i = left; i <= right; i++) items.push(i);
  if (right < total - 1) items.push("ellipsis");
  items.push(total);
  return items;
}

export default function HistoryPage() {
  // useSearchParams needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <Expenses />
    </Suspense>
  );
}

function Expenses() {
  const add = useAdd();
  const { data: categories } = useCategories();
  const monthlyQuery = useMonthlySeries(12);
  const { data: budgets, isLoading: loadingBudgets } = useBudgets();
  const overall = budgets?.find((b) => b.category_id === null);
  const budget = overall ? Number(overall.amount) : null;
  const url = useUrlState();

  const search = url.get("q");
  const category = url.get("category");
  const month = url.get("month");
  const from = url.get("from");
  const to = url.get("to");
  const page = Math.max(1, Number(url.get("page")) || 1);

  const setPage = (n: number) => url.set({ page: n > 1 ? String(n) : "" });
  // Any filter change starts again from page 1.
  const filter = (patch: Record<string, string>) => url.set({ ...patch, page: "" });

  // The box updates as you type; the address (and the search) follow shortly after.
  const [searchInput, setSearchInput] = useState(search);
  const sent = useRef(search);
  const { set: setUrl } = url;
  useEffect(() => {
    const next = searchInput.trim();
    if (next === sent.current) return;
    const t = setTimeout(() => {
      sent.current = next;
      setUrl({ q: next, page: "" });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, setUrl]);
  // The address changed some other way (a link, Back, Clear): show that instead.
  useEffect(() => {
    if (search === sent.current) return;
    sent.current = search;
    setSearchInput(search);
  }, [search]);

  const [customOpen, setCustomOpen] = useState(false);
  const custom = !month && (customOpen || Boolean(from) || Boolean(to));
  const period = month || (custom ? "custom" : "all");
  const choosePeriod = (value: string) => {
    setCustomOpen(value === "custom");
    filter({ month: value === "all" || value === "custom" ? "" : value, from: "", to: "" });
  };

  const months = useMemo(() => {
    const now = new Date();
    const list = Array.from({ length: MONTHS_BACK }, (_, i) =>
      format(subMonths(now, i), "yyyy-MM"),
    );
    // A link can point further back than the list goes.
    return month && !list.includes(month) ? [...list, month] : list;
  }, [month]);

  const filters = useMemo(() => {
    const f: Omit<ExpenseQueryParams, "page" | "page_size"> = {};
    if (search) f.search = search;
    if (category) f.category_id = Number(category);
    const first = month ? `${month}-01` : from;
    const last = month ? format(endOfMonth(parseISO(`${month}-01`)), "yyyy-MM-dd") : to;
    if (first) f.start = new Date(`${first}T00:00:00`).toISOString();
    if (last) f.end = new Date(`${last}T23:59:59.999`).toISOString();
    return f;
  }, [search, category, month, from, to]);

  const params = useMemo(() => ({ ...filters, page, page_size: PAGE_SIZE }), [filters, page]);
  const { data, isLoading, isError, isPlaceholderData, refetch } = useExpenses(params);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  // Deleting the last row of the last page leaves that page empty: step back.
  useEffect(() => {
    if (data && !isPlaceholderData && page > totalPages) {
      setUrl({ page: totalPages > 1 ? String(totalPages) : "" });
    }
  }, [data, isPlaceholderData, page, totalPages, setUrl]);

  // Remount the list only when a different page of results has arrived, so
  // paging swaps rows at once while adding or deleting still animates.
  const listKey = useRef("");
  if (!isPlaceholderData) listKey.current = JSON.stringify(params);

  const hasFilters = Object.keys(filters).length > 0;
  const clearFilters = () => {
    setCustomOpen(false);
    setSearchInput("");
    sent.current = "";
    url.set({ q: "", category: "", month: "", from: "", to: "", page: "" });
  };

  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const doExport = async (type: ExportFormat) => {
    setExporting(type);
    try {
      await downloadExpensesExport(type, filters);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight">Expenses</h1>
        <p className="text-sm text-muted-foreground">
          Everything you&apos;ve spent. Tap one to edit it.
        </p>
      </header>

      <FadeIn>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Spending by month</CardTitle>
            <p className="text-sm text-muted-foreground">
              Pick a month to see its expenses.
              {budget !== null && (
                <>
                  {" "}
                  <span className="font-medium text-rose-600 dark:text-rose-400">Red</span> is what
                  went over your {formatCurrency(budget)} monthly budget.
                </>
              )}
            </p>
          </CardHeader>
          <CardContent>
            {monthlyQuery.isLoading || loadingBudgets ? (
              <Skeleton className="h-48 w-full" />
            ) : monthlyQuery.data ? (
              <MonthlyBar
                data={monthlyQuery.data.points}
                budget={budget}
                selected={month}
                onSelect={(m) => choosePeriod(m || "all")}
              />
            ) : (
              <ErrorState
                message="We couldn’t load your months."
                onRetry={() => void monthlyQuery.refetch()}
              />
            )}
          </CardContent>
        </Card>
      </FadeIn>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_11rem_13rem]">
            <div className="relative col-span-2 lg:col-span-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Search expenses by name"
                placeholder="Search by name…"
                className="pl-9"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
            <Select value={period} onValueChange={choosePeriod}>
              <SelectTrigger aria-label="Period">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any time</SelectItem>
                <SelectItem value="custom">Choose dates…</SelectItem>
                {months.map((m, i) => (
                  <SelectItem key={m} value={m}>
                    {i === 0 ? "This month" : format(parseISO(`${m}-01`), "MMMM yyyy")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={category || "all"}
              onValueChange={(v) => filter({ category: v === "all" ? "" : v })}
            >
              <SelectTrigger aria-label="Category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categories?.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Collapse open={custom}>
            <div className="grid grid-cols-2 gap-3 p-1">
              <div className="space-y-1.5">
                <Label htmlFor="from">From</Label>
                <DatePicker
                  id="from"
                  value={from}
                  max={to || undefined}
                  onChange={(d) => filter({ from: d })}
                  placeholder="Any date"
                  clearable
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="to">To</Label>
                <DatePicker
                  id="to"
                  value={to}
                  min={from || undefined}
                  onChange={(d) => filter({ to: d })}
                  placeholder="Any date"
                  clearable
                />
              </div>
            </div>
          </Collapse>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-4">
            <p className="tnum mr-auto text-sm text-muted-foreground" aria-live="polite">
              {data && (
                <>
                  <span className="font-semibold text-foreground">
                    {formatCurrency(data.total_amount)}
                  </span>{" "}
                  in {data.total} {data.total === 1 ? "expense" : "expenses"}
                </>
              )}
            </p>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-4 w-4" /> Clear filters
              </Button>
            )}
            {data && data.total > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" disabled={exporting !== null}>
                    <Download className="h-4 w-4" /> {exporting ? "Exporting…" : "Export"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => doExport("xlsx")}>
                    <FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => doExport("pdf")}>
                    <FileText className="h-4 w-4" /> PDF
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <ErrorState message="We couldn’t load your expenses." onRetry={() => void refetch()} />
          ) : data && data.items.length > 0 ? (
            <>
              {/* The current rows stay on screen, dimmed, while the next ones load. */}
              <div
                className={`transition-opacity duration-200 ${isPlaceholderData ? "opacity-60" : ""}`}
              >
                <ExpenseList key={listKey.current} expenses={data.items} />
              </div>
              {totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-5 flex flex-wrap items-center justify-center gap-1.5"
                >
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-10 w-10"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>

                  {getPageItems(page, totalPages).map((item, i) =>
                    item === "ellipsis" ? (
                      <span
                        key={`ellipsis-${i}`}
                        className="px-1 text-sm text-muted-foreground"
                        aria-hidden
                      >
                        …
                      </span>
                    ) : (
                      <Button
                        key={item}
                        variant="outline"
                        size="icon"
                        className={`tnum relative h-10 w-10 ${item === page ? "border-transparent text-white hover-on:bg-transparent hover-on:text-white" : ""}`}
                        aria-label={`Page ${item}`}
                        aria-current={item === page ? "page" : undefined}
                        onClick={() => setPage(item)}
                      >
                        {item === page && (
                          <motion.span
                            layoutId="active-page"
                            className="absolute inset-0 rounded-[inherit] bg-brand"
                            transition={{ type: "spring", stiffness: 480, damping: 34 }}
                          />
                        )}
                        <span className="relative">{item}</span>
                      </Button>
                    ),
                  )}

                  <Button
                    variant="outline"
                    size="icon"
                    className="h-10 w-10"
                    disabled={page >= totalPages}
                    onClick={() => setPage(page + 1)}
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </nav>
              )}
            </>
          ) : hasFilters ? (
            <EmptyState
              icon={<Search className="h-7 w-7" />}
              title="No matching expenses"
              description="Nothing fits these filters."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="h-7 w-7" />}
              title="No expenses yet"
              description="Add one and it shows up here."
              action={
                <Button onClick={() => add("expense")}>
                  <Plus className="h-5 w-5" /> Add an expense
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
