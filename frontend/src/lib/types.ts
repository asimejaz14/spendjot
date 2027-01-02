// Shapes mirroring the FastAPI responses.

export type ThemePref = "light" | "dark" | "system";

export interface User {
  id: string;
  email: string;
  phone: string | null;
  display_name: string | null;
  theme: ThemePref;
  currency: string;
  /** Weekly summary and product news. */
  email_updates: boolean;
  /** The demo account is showing instead of the signed-in one. */
  is_demo: boolean;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  icon: string;
  sort_order: number;
}

export interface Expense {
  id: string;
  name: string;
  amount: string; // 2-decimal string from the API
  description: string | null;
  spent_at: string; // ISO
  category: Category;
  created_at: string;
}

export interface ExpenseListResponse {
  items: Expense[];
  total: number;
  page: number;
  page_size: number;
  total_amount: string;
}

export interface ParsedExpense {
  name: string;
  amount: string | null;
  category_id: number | null;
  category_name: string | null;
  spent_at: string;
}

export interface CategoryBreakdown {
  category_id: number;
  slug: string;
  name: string;
  icon: string;
  total: string;
  count: number;
}

export interface DashboardSummary {
  month_total: string;
  month_label: string;
  expense_count: number;
  daily_average: string;
  top_category: CategoryBreakdown | null;
  by_category: CategoryBreakdown[];
  recent: Expense[];
}

export interface MonthlyPoint {
  month: string;
  label: string;
  total: string;
  count: number;
}

export interface MonthlySeries {
  points: MonthlyPoint[];
}

export interface DailyPoint {
  date: string; // ISO "YYYY-MM-DD"
  day: number; // day of month, 1..31
  label: string; // short axis label
  total: string | null; // null for days later than today
  count: number;
}

export interface DailySeries {
  month_label: string;
  points: DailyPoint[];
}

export interface ApiToken {
  id: string;
  name: string;
  prefix: string;
  last_used_at: string | null;
  created_at: string;
}

export interface ApiTokenCreated extends ApiToken {
  token: string; // full plaintext, returned only at creation
}

export interface CategoryMover {
  category_id: number;
  name: string;
  icon: string;
  this_month: string;
  last_month: string;
  delta: string; // signed: this - last
}

export interface BiggestExpense {
  name: string;
  amount: string;
  category_name: string;
}

export interface Insights {
  this_month_label: string;
  this_month_total: string;
  last_month_total: string;
  delta_pct: number | null; // null when last month was 0
  top_mover: CategoryMover | null;
  biggest_expense: BiggestExpense | null;
}

export interface Budget {
  id: string;
  category_id: number | null; // null = overall monthly budget
  amount: string;
}

export interface BudgetLine {
  category_id: number;
  slug: string | null;
  name: string;
  icon: string | null;
  budget: string;
  spent: string;
  remaining: string; // budget - spent (negative once over)
  pct: number; // spent / budget
}

export interface OverallProgress {
  budget: string | null;
  spent: string;
  remaining: string | null;
  pct: number | null;
  safe_per_day: string | null;
  projected_month_end: string;
  on_track: boolean | null;
}

export interface BudgetProgress {
  month_label: string;
  day_of_month: number;
  days_in_month: number;
  days_left: number;
  overall: OverallProgress;
  categories: BudgetLine[];
}

export interface ApiErrorShape {
  error: { code: string; message: string };
}

/** A draft row read from a spreadsheet / pasted cells — reviewed before saving. */
export interface ImportRow {
  name: string;
  amount: string | null;
  category_id: number | null;
  spent_at: string | null; // naive local "yyyy-MM-ddTHH:mm"
  description: string | null;
  warnings: string[];
}

export interface ImportPreview {
  rows: ImportRow[];
  skipped: number;
  truncated: boolean;
}

export interface BulkCreateResult {
  created: number;
  total_amount: string;
}

/** "lent" = someone owes me (to collect); "borrowed" = I owe someone (to return). */
export type LoanDirection = "lent" | "borrowed";

export interface LoanPayment {
  id: string;
  amount: string;
  paid_on: string; // "YYYY-MM-DD"
}

export interface Loan {
  id: string;
  direction: LoanDirection;
  person: string;
  amount: string;
  loan_date: string; // "YYYY-MM-DD"
  due_date: string | null;
  note: string | null;
  repaid: string;
  remaining: string;
  settled_on: string | null; // set once fully repaid
  is_overdue: boolean;
  payments: LoanPayment[]; // oldest first
}

export interface LoanTotals {
  remaining: string;
  open_count: number;
  overdue_count: number;
}

export interface LoanList {
  items: Loan[];
  lent: LoanTotals;
  borrowed: LoanTotals;
}
