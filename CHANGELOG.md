# Changelog

All notable changes to this project are documented here, phase by phase.

## [1.0.0] — Phases 1–8: complete application — 2026-12-21

### Added
- **Phase 1 — Auth & profile**: register, login, logout, `GET /auth/me`, forgot/reset password (SHA-256 token, 30-minute single use; link shown on screen in development), profile, currency and theme, change password, delete account. JWT in an httpOnly `SameSite=Strict` cookie, `Origin` check on writes, user status re-checked on every request, role-based routes (admins never reach financial endpoints). Category CRUD (system categories read-only). Auth pages with password checklist and demo-login buttons in development.
- **Phase 2 — Accounts & transactions**: account CRUD with derived balances, archive instead of delete when in use, transfers; transaction CRUD with search, filters, sorting and pagination; receipt attachments via `multer` (JPG/PNG/WebP/PDF, 5 MB, owner-only download).
- **Phase 3 — Dashboard**: net worth, month totals with change vs last month, cash-flow and category charts, budget status, upcoming payments, recent activity.
- **Phase 4 — Budgets & goals**: budget CRUD, copy from previous month, 80 % / 100 % alerts (atomic claim, re-armed if spending drops), 50/30/20 planner; savings goals with contributions (optionally transferred from an account), completion detection and deadline reminders.
- **Phase 5 — Loans & recurring**: loan CRUD, EMI calculator and amortization schedule, payoff projection chart, EMI payments and prepayments with principal/interest split, undo latest payment, auto-pay through a linked recurring rule; subscriptions (pause, resume, auto-post); recurring income/expense rules; an in-process scheduler (startup, hourly, on login) posts due items with row locks and sends EMI and subscription reminders.
- **Phase 6 — Reports**: preset and custom ranges, daily or monthly series, category and account breakdowns, top expenses, yearly overview, CSV export (UTF-8 BOM, formula-injection guard) and PDF export in the browser (`jspdf` + `jspdf-autotable`).
- **Phase 7 — Insights**: financial-health score with five weighted components, unusual-spending detection (mean + 2σ or IQR, leave-one-out), spending forecast (weighted average or linear regression) with month-to-date pace, category comparison vs the 3-month average, plain-language observations, and an "Informational only. Not financial advice." disclaimer.
- **Phase 8 — Admin, notifications & polish**: admin stats, user search and filters, enable/disable, role change, audit log, system health; notification centre with filters, mark read / all, delete, plus a topbar bell and unread badge; toast messages, empty and error states, skeletons, keyboard focus and ARIA labels throughout.
- **Tests**: 16 end-to-end API tests (register → CRUD → reports → isolation between users → cleanup), skipped automatically if no database is reachable.
- **Docs**: README feature list, full API table and design decisions; architecture decisions; database notes; full Postman collection.

### Changed
- `categories.owner_key` and `budgets.category_key` are now `VIRTUAL` generated columns. MySQL 8 rejects cascading foreign keys on base columns of `STORED` generated columns.
- New column `loans.recurring_rule_id` (FK to `recurring_rules`, `ON DELETE SET NULL`) for loan auto-pay. Seed data links the demo car loan to its EMI rule.
- **Upgrading from 0.1.0 needs `npm run db:setup -- --force`**, which recreates the database.
- Removed the stray `i` dependency from the root `package.json`.

### Verified
- Server: 30/30 tests pass (16 integration, 3 HTTP, 6 finance, 5 money) on MySQL 8.0.
- Client: ESLint has no errors; production build succeeds.
- Every page loaded in headless Chrome for the demo user and the admin with no console errors; PDF export produces a valid file.
- Demo figures: loan outstanding ₹5,43,719.56 (7 paid, 53 left), health score 65 (Fair), October ₹32,490 shopping outlier flagged.

## [0.1.0] — Phase 0: Foundation — 2026-12-21

### Added
- **Project structure**: `client/` (React + Vite), `server/` (Express), `database/`, `docs/`, root scripts.
- **Database** (`database/schema.sql`): 15 normalized InnoDB tables — users, password_resets, categories, accounts, transactions, budgets, savings_goals, goal_contributions, subscriptions, recurring_rules, loans, loan_payments, notifications, audit_log, attachments — with foreign keys, cascade rules, unique keys, indexes, CHECK constraints and `DECIMAL(12,2)` money. Views `v_account_balances` and `v_monthly_summary`.
- **Seed data** (`database/seed.sql`), generated deterministically by `database/tools/generate-seed.js`: 5 users (1 admin, 1 disabled), 22 system categories + 1 custom, 9 accounts, 386 transactions (June → 20 Dec 2026), 56 budgets with consistent alert flags, 4 goals with 18 contributions, a car loan with 7 EMI payments, 7 subscriptions, 9 recurring rules, 52 notifications. Includes a deliberate October outlier for anomaly detection.
- **Server**: env validation, MySQL pool (decimals as strings, parameterized `execute`), Helmet, CORS allow-list, global and auth rate limiters, JSON 404 and central error handler, `GET /api/health` with DB ping, graceful shutdown.
- **Decimal-safe money** (`server/utils/money.js`) using BigInt paise, and **EMI / amortization** (`server/utils/finance.js`) implementing `EMI = P·r·(1+r)^n / ((1+r)^n − 1)` with schedules that close at exactly ₹0.00.
- **DB tooling**: `npm run db:setup` (refuses to overwrite without `--force`), `npm run db:check`.
- **Tests**: 14 `node:test` cases (money maths, EMI, outstanding balance, HTTP 404/400, security headers).
- **Client**: Tailwind v4 design tokens (blue/teal palette), light/dark/system theme without flash, collapsible sidebar with phase badges, mobile drawer, skip link, focus states, reduced-motion support, Framer Motion page/card transitions, live System Status page, "scheduled for phase N" module pages (no mock data), 404 page.
- **Docs**: README, architecture & plan, database reference, Postman collection.

### Verified
- Schema and seed load on MariaDB 10.11; seven constraint tests reject invalid rows.
- Seeded account balances in `v_account_balances` match the generator's ledger.
- Server tests 14/14 pass; client ESLint clean; production build succeeds.
- API + Vite proxy run together; screenshots checked in light, dark and mobile.
