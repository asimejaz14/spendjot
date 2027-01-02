# SpendJot — Session Handoff Context

> Drop this file in the repo root and point your local Claude Code / dev setup at it.
> It summarizes the project, how to run it, and the work done in the latest cloud session
> so you can continue seamlessly. Last synced commit: **`df810d0`** on `main`.

---

## 1. What this is

**SpendJot** — a fast personal expense tracker ("jot an expense, see where your money goes").
PKR (₨) currency. Full-stack monorepo.

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind (HSL design tokens), Radix UI,
  framer-motion 11, recharts, next-themes, sonner, react-query 5. Deployed on **Vercel**.
- **Backend:** FastAPI (async SQLAlchemy, Pydantic v2), Alembic migrations, JWT auth
  (bearer access token + httpOnly refresh cookie), bcrypt PINs, pytest. Deployed on **Render** (Docker).
- **DB:** Supabase Postgres (prod). Local: Postgres via docker-compose.
- **Extras:** Siri/Apple-Shortcuts voice expense entry via Azure OpenAI (`gpt-5-mini`,
  AI Foundry v1 Responses API) with a rule-based fallback parser.

### Repo layout
```
backend/    FastAPI app, Alembic migrations (backend/alembic/versions), tests, Dockerfile
frontend/   Next.js app (src/app App Router, src/components, src/lib)
docs/       VOICE_SHORTCUT.md + the Apple Shortcut plist
render.yaml Render blueprint (backend); DEPLOYMENT.md has the full deploy guide
docker-compose.yml  full-stack local run
```

---

## 2. Run it locally

**Option A — Docker (simplest):**
```bash
# Local Postgres + backend + frontend, all in containers:
docker compose --profile local-db up --build
# → frontend http://localhost:3000, API http://localhost:8000
```

**Option B — manual (best for active dev):**
```bash
# 1) Postgres: either docker compose --profile local-db up db, or a local/Supabase DB.

# 2) Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # then edit DATABASE_URL, JWT_SECRET_KEY, etc.
alembic upgrade head          # runs migrations (also seeds categories)
uvicorn app.main:app --reload --port 8000

# 3) Frontend
cd frontend
npm install
cp .env.example .env.local    # NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
npm run dev                   # http://localhost:3000
```

**Checks before pushing:**
```bash
cd frontend && npx tsc --noEmit && npm run build      # type + build
cd backend  && source .venv/bin/activate && pytest -q # 67 tests
```

### Env vars (NOT in git — see `*.env.example`)
- **Backend:** `DATABASE_URL` (asyncpg), `JWT_SECRET_KEY`, `CORS_ORIGINS`, `FRONTEND_URL`,
  SMTP_* (welcome email; blank password disables), `AZURE_OPENAI_ENDPOINT` /
  `AZURE_OPENAI_API_KEY` / `AZURE_OPENAI_DEPLOYMENT=gpt-5-mini` (voice; blank → rule-based
  fallback), `CRON_SECRET` (weekly recap), `SEED_DEMO_DATA`.
- **Frontend:** `NEXT_PUBLIC_API_BASE_URL`. In prod, Vercel reverse-proxies `/api/*` to Render.
- Real prod values live in the **Render** and **Vercel** dashboards only.

---

## 3. Architecture notes you'll want

- **Auth:** `POST /api/v1/auth/*`; access token (bearer) + httpOnly refresh cookie. PINs are
  6-digit, bcrypt-hashed. Login throttling via `MAX_FAILED_LOGINS` / `LOCKOUT_MINUTES`.
- **API prefix:** everything under `/api/v1`.
- **Loans** (`/loans`): `lent` = to collect, `borrowed` = to return. What's left is derived from
  `loan_payments`, never stored. Kept out of expense totals and budgets on purpose.
- **Timezone:** store and query in UTC, group days/months by `APP_TIMEZONE` (`timeutils.py`).
- **react-query keys** (`frontend/src/lib/queries.ts`): `["dashboard",...]`, `["expenses",...]`,
  `["budgets",...]`, `["categories"]`. Expense mutations invalidate `expenses` + `dashboard` + `budgets`.
- **Charts:** recharts, brand colors via CSS vars `--chart-*`. `MonthlyBar` (history),
  `CategoryDonut` (dashboard), daily/monthly series.
- **Look:** one flat brand green (`bg-brand`, `--brand` in `globals.css`). No gradients, glows or
  gradient text.
- **Adding things:** one Add button and dialog everywhere (`components/add/`, `useAdd()`, shortcut
  "N") for an expense, money lent, money borrowed, several rows or a file import. Pages don't get
  their own Add button, except in empty states.
- **Expenses page** (nav label; the URL is still `/history`): filters live in the URL
  (`lib/use-url-state.ts`). Dashboard figures link to it with `expensesHref()`.
- **Spending by month** splits each bar at the overall monthly budget: green up to it, red above.
  Only the current budget is stored, so past months are compared with today's figure.
- **Loans page** opens with a dashboard (`components/loans/loans-dashboard.tsx`) worked out in the
  browser from `GET /loans`; the full list sits below it.
- **Deleting an expense** is one tap with Undo in the toast. Undo re-creates it, so it gets a new id.
- **Demo data** (Settings switch, for product videos): each user can have one demo account
  (`users.demo_owner_id`). The browser sends `X-Demo-Mode: 1` and `get_current_user` swaps it in, so
  new endpoints work in demo mode as long as they use `CurrentUser`. Use `RealUser` only when the
  real account is needed. Queries over *all* users must skip demo accounts. Data: `demo_service.py`.
- **Emails, PDF and Excel** share the app's light theme through `backend/app/core/brand.py`; change it
  together with `globals.css`. The PDF (`pdf_report.py`) embeds fonts from `app/assets/fonts` (the
  app's own Inter and Sora, Latin only). Import prefers a sheet named "Expenses", so exports re-import.
- **Optional emails** (weekly recap, what's new) follow `users.email_updates` (on by default, migration
  0013) and carry an unsubscribe link (`/unsubscribe`, `api/v1/emails.py`). Any new bulk email must
  check the flag and pass `unsubscribe_token`. Welcome and PIN emails always send.
- **Siri setup is hidden for now** (Jan 2027): `components/settings/voice-access-card.tsx` is kept but
  not shown in Settings. The voice and token endpoints still work.
- **Migrations** run automatically on Render deploy (`backend/docker-entrypoint.sh` →
  `alembic upgrade head`). **A new category/column only appears in prod after that runs.**

### ⚠️ Categories are defined in FOUR places — keep them in sync
A new category must be added to all of:
1. `backend/alembic/versions/00NN_add_*.py` — the migration (idempotent `ON CONFLICT (slug)`).
2. `backend/app/core/categories.py` — canonical seed list (used by `seed.py` + tests).
3. `frontend/src/components/categories/category-icon.tsx` — `ICONS` map (lucide icon).
4. `backend/app/services/parse_service.py` — `_CATEGORY_KEYWORDS` (voice/quick-add routing;
   keep keywords distinct so parser scores don't tie).

Current categories (id / slug): food(1), utility(2), shisha(3), entertainment(4), travel(5),
misc(6), grocery(7), medical(8), maintenance(9), pets(10), **gym(11), lifestyle(12 "Life Style"),
subscription(13)**. Migration head is **`0011`** (loans).

---

## 4. Work done in the latest session (all on `main`, newest first)

| Commit | What |
|--------|------|
| `df810d0` | **Fix "Spending by month" Y-axis ₨ labels** — removed negative chart `left` margin (was clipping widest labels) and set `YAxis width=76` so labels never wrap. Aligned for 2 or 12+ bars. |
| `0d84a49` | **Fix profile dropdown stuck after first open** — the `asChild` menu item (Settings `<Link>`) was a motion-wrapped Slot whose exit never completed, so AnimatePresence never unmounted and Radix's modal `pointer-events:none` stayed stuck. Now `asChild` items render as a **plain `Slot`** (no motion). |
| `ba0a5b7` | Empty commit to re-trigger Vercel deploy. |
| `e3fe910` | **Fix invisible Settings menu item** (same Slot-variant root cause, earlier attempt) **+ budget ₨ input alignment** (`left-3`/`pl-8`). |
| `a9492e8` | **Animated light/dark theme switch** (View Transitions circular reveal from the toggle — `frontend/src/lib/theme-transition.ts`) **+ Vercel Analytics** (`@vercel/analytics`, `<Analytics/>` in `src/app/layout.tsx`). |
| `db25c7f` | **"Subscription" category** (migration 0010). |
| (earlier) | **"Gym" + "Life Style" categories** (migration 0009); **self-hosted fonts** (`next/font/local`, committed woff2 under `frontend/src/app/fonts/`) to fix flaky Vercel builds; **live Budget updates** + **in-place history pagination** (`keepPreviousData`). |

### Gotchas / conventions established this session
- **Fonts are self-hosted** (`next/font/local`). Do NOT switch back to `next/font/google` — the
  build-time Google fetch is flaky on Vercel CI.
- **Dropdown `asChild` items must be a plain `Slot`**, never a motion component (breaks the menu).
- **Theme switch** uses the View Transitions API and applies the resolved `<html>` class
  *synchronously inside the transition callback* (next-themes applies it later in an effect, which
  would miss the snapshot). Falls back to instant switch when unsupported / reduced-motion.
- Work was pushed **directly to `main`** at the user's request (no PR flow this session).

---

## 5. Open / follow-up items
- **Vercel Analytics**: code is in, but traffic only records once Analytics is **enabled in the
  Vercel dashboard** (Project → Analytics). Also offered (not done): `@vercel/speed-insights`.
- **Vercel deploy hiccup**: a push once didn't show a new deployment — if it recurs, check
  Project → Settings → Git (production branch = `main`, integration connected).
- **Deferred feature**: multi-category expenses (one expense in several categories). Not started —
  needs a product decision on how multi-category affects per-category totals/budgets
  (double-count vs split vs primary+tags).
- After any migration lands, prod needs `alembic upgrade head` (automatic on Render deploy).

---

## 6. Quick orientation for a fresh Claude Code session
Start by reading: `README.md`, `DEPLOYMENT.md`, `frontend/src/lib/queries.ts`,
`backend/app/core/categories.py`, `backend/app/main.py`, and `backend/alembic/versions/` (head `0011`).
The conversation history from the cloud session does **not** carry over — only committed code + this file do.
