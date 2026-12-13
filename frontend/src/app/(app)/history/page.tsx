"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MonthlyBar } from "@/components/dashboard/monthly-bar";
import { ExpenseList } from "@/components/expense/expense-list";
import { EmptyState } from "@/components/feedback/empty-state";
import { FadeIn } from "@/components/feedback/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DatePicker } from "@/components/ui/date-picker";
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
  useCategories,
  useExpenses,
  useMonthlySeries,
  type ExpenseQueryParams,
} from "@/lib/queries";

const PAGE_SIZE = 10;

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
  const { data: categories } = useCategories();
  const monthlyQuery = useMonthlySeries(12);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Any filter change resets to page 1.
  useEffect(() => setPage(1), [search, categoryId, startDate, endDate]);

  const params: ExpenseQueryParams = useMemo(() => {
    const p: ExpenseQueryParams = { page, page_size: PAGE_SIZE };
    if (search) p.search = search;
    if (categoryId !== "all") p.category_id = Number(categoryId);
    if (startDate) p.start = new Date(`${startDate}T00:00:00`).toISOString();
    if (endDate) p.end = new Date(`${endDate}T23:59:59`).toISOString();
    return p;
  }, [page, search, categoryId, startDate, endDate]);

  const { data, isLoading, isError, isPlaceholderData } = useExpenses(params);

  const hasFilters =
    Boolean(search) || categoryId !== "all" || Boolean(startDate) || Boolean(endDate);

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setCategoryId("all");
    setStartDate("");
    setEndDate("");
  };

  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const doExport = async (format: ExportFormat) => {
    setExporting(format);
    try {
      await downloadExpensesExport(format, {
        search: search || undefined,
        category_id: categoryId !== "all" ? Number(categoryId) : undefined,
        start: startDate ? new Date(`${startDate}T00:00:00`).toISOString() : undefined,
        end: endDate ? new Date(`${endDate}T23:59:59`).toISOString() : undefined,
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(null);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight">History</h1>
        <p className="text-sm text-muted-foreground">
          Browse and search everything you&apos;ve spent.
        </p>
      </header>

      <FadeIn>
        <Card>
          <CardHeader>
            <CardTitle>Spending by month</CardTitle>
          </CardHeader>
          <CardContent>
            {monthlyQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : monthlyQuery.data ? (
              <MonthlyBar data={monthlyQuery.data.points} />
            ) : null}
          </CardContent>
        </Card>
      </FadeIn>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </CardTitle>
          {/* Clear pops in only while a filter is active. */}
          <AnimatePresence initial={false}>
            {hasFilters && (
              <motion.div
                initial={{ opacity: 0, scale: 0.85, x: 8 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.85, x: 8 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
              >
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="h-4 w-4" /> Clear
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name…"
              className="pl-9"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="from">From</Label>
              <DatePicker
                id="from"
                value={startDate}
                max={endDate || undefined}
                onChange={setStartDate}
                placeholder="Any date"
                clearable
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="to">To</Label>
              <DatePicker
                id="to"
                value={endDate}
                min={startDate || undefined}
                onChange={setEndDate}
                placeholder="Any date"
                clearable
              />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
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
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">
            {data ? `${data.total} ${data.total === 1 ? "expense" : "expenses"}` : "Results"}
          </CardTitle>
          <div className="flex items-center gap-3">
            {data && data.total > 0 && (
              <span className="tnum hidden text-sm text-muted-foreground sm:inline">
                Total: <span className="font-semibold text-foreground">{formatCurrency(data.total_amount)}</span>
              </span>
            )}
            {data && data.total > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" disabled={exporting !== null}>
                    <Download className="h-4 w-4" /> Export
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => doExport("xlsx")} disabled={exporting !== null}>
                    <FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => doExport("pdf")} disabled={exporting !== null}>
                    <FileText className="h-4 w-4" /> PDF
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              We couldn&apos;t load your expenses. Please try again.
            </p>
          ) : data && data.items.length > 0 ? (
            <>
              {/*
               * While the next page loads, keepPreviousData keeps the current
               * rows on screen (no skeleton flash, no layout collapse, so the
               * viewport stays put). We just dim them for feedback. The list is
               * keyed on the returned page/total so the stagger-in animation
               * replays on the *new* rows once they arrive, not on the
               * placeholder rows at click time.
               */}
              <div
                className={`transition-opacity duration-200 ${isPlaceholderData ? "opacity-60" : "opacity-100"}`}
              >
                <ExpenseList
                  key={`${data.page}:${data.total}:${data.items[0]?.id ?? ""}`}
                  expenses={data.items}
                />
              </div>
              {totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-5 flex flex-wrap items-center justify-center gap-1.5"
                >
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                        className={`tnum relative h-9 w-9 ${item === page ? "border-transparent text-white hover-on:bg-transparent hover-on:text-white" : ""}`}
                        aria-label={`Page ${item}`}
                        aria-current={item === page ? "page" : undefined}
                        onClick={() => setPage(item)}
                      >
                        {item === page && (
                          <motion.span
                            layoutId="active-page"
                            className="absolute inset-0 rounded-[inherit] bg-brand shadow-glow"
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
                    className="h-9 w-9"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </nav>
              )}
            </>
          ) : (
            <EmptyState
              icon={<Search className="h-7 w-7" />}
              title={hasFilters ? "No matching expenses" : "No expenses yet"}
              description={
                hasFilters
                  ? "Try adjusting your filters or clearing them."
                  : "Once you add expenses, they'll show up here."
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
