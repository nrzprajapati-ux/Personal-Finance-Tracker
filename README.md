# Personal Finance Tracker

A full-stack personal finance application: record income and expenses across multiple accounts, set budgets, track savings goals, loans/EMIs and subscriptions, and get reports and insights. Built as an academic software-engineering project.

| Layer    | Technology |
|----------|------------|
| Frontend | React 19, Vite, React Router, Tailwind CSS v4, Recharts, Framer Motion, Lucide React, Axios, jsPDF |
| Backend  | Node.js, Express 5, JWT (httpOnly cookie), bcrypt, express-validator, Helmet, CORS, express-rate-limit, multer |
| Database | MySQL 8 (via `mysql2`); also tested on MariaDB 10.11 |

> **Status: v1.0.0 — all phases (0–8) complete.** See [CHANGELOG.md](CHANGELOG.md) for what each phase delivered and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

### Features

- **Accounts & transactions**: bank, cash, card and wallet accounts with derived balances; income, expenses and transfers; search, filters, pagination; receipt attachments (JPG/PNG/WebP/PDF, 5 MB).
- **Dashboard**: net worth, month income/expense/savings, cash-flow and category charts, budget status, upcoming payments, recent activity.
- **Budgets**: per-category monthly limits, 80 % / 100 % alerts (sent once, re-armed if spending drops), copy from previous month, 50/30/20 monthly planner.
- **Savings goals**: target and deadline, contributions (optionally transferred from an account), progress rings, deadline reminders.
- **Loans & EMI**: EMI calculator with amortization schedule, payoff chart, payments and prepayments, optional auto-pay.
- **Recurring**: subscriptions and recurring income/expense rules posted automatically by an in-process scheduler, with reminders.
- **Reports**: preset or custom ranges, charts, yearly overview, CSV export (formula-injection safe) and PDF export.
- **Insights**: financial-health score, unusual-spending detection, monthly spending forecast, category comparison (informational only).
- **Notifications**: in-app bell and page for budget, EMI, subscription and goal alerts.
- **Admin**: user statistics, enable/disable users, role changes, audit log, system health. Admins never see users' financial data.
- **Auth & settings**: registration, login, welcome and password-reset emails (without an email service, the reset link is shown on screen in development), profile, currency, theme, change password, custom categories, account deletion.

---

## 1. Prerequisites

- **Node.js 18.18+** (20 or 22 LTS recommended) and npm
- **MySQL 8.0+** (or MariaDB 10.6+) running locally
- Git, VS Code, and Postman (optional, for API testing)

## 2. Project structure

```
personal-finance-tracker/
├── client/                 React + Vite frontend
│   └── src/
│       ├── components/     Reusable UI (Sidebar, Topbar, ui/Card, ui/Badge …)
│       ├── context/        React context providers (theme; auth in Phase 1)
│       ├── hooks/          useTheme, useMediaQuery, useLocalStorage
│       ├── layouts/        AppLayout (collapsible sidebar, mobile drawer)
│       ├── pages/          Route pages
│       ├── routes/         Route table + sidebar navigation config
│       ├── services/       Axios instance and API service modules
│       └── utils/          Formatting (currency/date) and helpers
├── server/                 Express REST API
│   ├── config/             env loading/validation, MySQL pool
│   ├── controllers/        Request handlers
│   ├── middleware/         Error handling, rate limiting (auth in Phase 1)
│   ├── models/             Data-access functions (parameterized SQL)
│   ├── routes/             Routers mounted under /api
│   ├── services/           Business logic (budgets, insights, EMI …)
│   ├── utils/              money.js (decimal-safe), finance.js (EMI), ApiError
│   ├── validators/         express-validator rule sets
│   ├── database/           setup.js, check-connection.js
│   ├── tests/              node:test unit + HTTP tests
│   ├── app.js              Express app (middleware + routes)
│   └── server.js           HTTP server entry point
├── database/
│   ├── schema.sql          15 tables + 2 views
│   ├── seed.sql            Six months of demo data (generated)
│   └── tools/generate-seed.js
├── docs/                   Architecture, database reference, Postman collection
├── tests/                  Pointer to test locations
├── .env.example
├── CHANGELOG.md
└── README.md
```

## 3. Installation

```bash
git clone <your-repo-url> personal-finance-tracker
cd personal-finance-tracker
npm run install:all          # installs server/ and client/ dependencies
cp .env.example .env         # then edit .env (see below)
```

### Environment variables

Edit `.env` in the project root. At minimum set:

| Variable | Purpose |
|----------|---------|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `JWT_SECRET` | Long random string (≥ 32 chars). Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_URL` | Allowed CORS origin(s), comma-separated. Default `http://localhost:5173` |

`.env` is git-ignored. Never commit it, and never put secrets in `client/` — only `VITE_`-prefixed variables reach the browser.

## 4. Database setup

### Quickest: the project's own MySQL server

If MySQL 8 is installed (the server binaries, not necessarily a running service), one command gives the project a private database. It lives in `database/local-mysql-data/` on port **3308** and never touches your system MySQL or its data:

```bash
npm run db:start     # first run: initialises it, creates user finance_app, writes .env, loads schema + demo data
npm run db:stop      # clean shutdown
npm run db:status
```

After a reboot, run `npm run db:start` again before `npm run dev:server`. The credentials are generated randomly and saved in `.env` (git-ignored). To start over, stop it and delete `database/local-mysql-data/` and `.env`. If MySQL is not in a standard location, set `MYSQL_BIN` to its `bin` folder.

### Option A — recommended: create a dedicated MySQL user

```sql
-- run as MySQL root
CREATE USER 'finance_app'@'localhost' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL PRIVILEGES ON finance_tracker.* TO 'finance_app'@'localhost';
FLUSH PRIVILEGES;
```

Put those credentials in `.env`, then:

```bash
npm run db:setup              # creates schema + loads seed data
npm run db:check              # verifies the connection and lists row counts
```

If the database already exists, `db:setup` refuses to touch it. To **drop and recreate** it (all data is lost):

```bash
npm run db:setup -- --force
npm run db:setup -- --force --no-seed   # empty schema, no demo data
```

### Option B — MySQL command line / Workbench

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

### Demo accounts (seed data)

| Role  | Email | Password |
|-------|-------|----------|
| User  | `demo@financetracker.test` | `Demo@12345` |
| Admin | `admin@financetracker.test` | `Admin@12345` |

The demo user (Aarav Sharma) has five accounts, 386 transactions from June to 20 December 2026, budgets, three savings goals, a car loan with seven EMI payments (auto-pay on), seven subscriptions and notifications. These credentials are for local testing only: because the passwords are public, the API refuses them for any request that does not come from the machine running the server (e.g. through a proxy or tunnel). Change an account's password before using it remotely. In development the login page has buttons that fill them in.

> **Upgrading from v0.1.0?** The schema changed (VIRTUAL generated columns, `loans.recurring_rule_id`). Re-create the database with `npm run db:setup -- --force` (this deletes existing data).

To regenerate `seed.sql` (deterministic output): `cd server && npm run seed:generate`.

## 5. Running the app

**One command** (from the project root):

```bash
npm run dev     # starts the project database, the API (port 5000) and the website (port 5173)
```

When everything is ready it prints **✔ Ready!** and opens the website in your browser. Press **Ctrl+C** to stop.

`npm run dev` sorts out the usual problems on its own:

| Situation | What happens |
|---|---|
| First run / new computer | Installs missing packages, creates the database, `.env` and demo data |
| `.env` deleted or its DB settings changed | Recreated / repaired from `database/local-mysql-credentials.json` |
| Database setup was interrupted or the database was dropped | Schema and demo data are loaded again |
| An old copy of the app still holds port 5000 or 5173 | That old copy is closed |
| Another program uses port 5000 or 5173 | The next free port is used (the API is told the website's new address) |
| The database stops while you work | Restarted automatically within about 10 seconds |
| PC was switched off without stopping MySQL | MySQL's crash recovery runs on the next start |

Options for `.env`: `USE_LOCAL_DB=false` (use your own MySQL from `DB_*`), `OPEN_BROWSER=false`, `LOCAL_DB_PORT=3309` (if 3308 is taken). In development the rate limits are raised and only failed logins count, so normal use never hits "Too many requests".

Or run the parts separately:

Open two terminals from the project root:

```bash
npm run dev:server    # API on http://localhost:5000  (nodemon, auto-restart)
npm run dev:client    # UI  on http://localhost:5173  (Vite)
```

Open http://localhost:5173 and sign in (or register). Admins also get a **System status** page with live API and database health. In development Vite proxies `/api/*` to the Express server, so no API URL is hard-coded in the frontend.

### Useful scripts

| Command (from root) | What it does |
|---|---|
| `npm test` | Server tests: money maths, EMI, HTTP/security behaviour, and end-to-end API tests (these need the database and are skipped if it is unreachable) |
| `npm run lint` | ESLint on the client |
| `npm run build` | Production build of the client into `client/dist` |
| `npm run db:check` | Test DB connection and print table row counts |

## 6. API

Base URL: `http://localhost:5000/api`. All responses are JSON: `{ "success": true, "data": … , "meta"?: … }` or `{ "success": false, "message": …, "details"?: { field: message } }`.

Authentication: `POST /auth/login` sets an **httpOnly, SameSite=Strict cookie** (`pft_token`). The token is never put in a response body. Postman and other API clients keep the cookie automatically after login, and the server also accepts the same JWT as an `Authorization: Bearer <token>` header. "User" routes require the `user` role; admins are limited to `/admin`, `/profile` and `/notifications`.

| Area | Endpoints | Access |
|---|---|---|
| Health | `GET /health` | public |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password` | public / signed in |
| Profile | `GET /profile`, `PUT /profile`, `PUT /profile/password`, `DELETE /profile` | signed in |
| Categories | `GET/POST /categories`, `PUT/DELETE /categories/:id` | user |
| Accounts | `GET/POST /accounts`, `GET/PUT/DELETE /accounts/:id`, `POST /accounts/transfer` | user |
| Transactions | `GET/POST /transactions` (filters: `from,to,type,account_id,category_id,q,min,max,sort,page,limit`), `GET/PUT/DELETE /transactions/:id`, `POST /transactions/:id/attachments` | user |
| Attachments | `GET/DELETE /attachments/:id` | user |
| Dashboard | `GET /dashboard?month=YYYY-MM` | user |
| Budgets | `GET/POST /budgets`, `PUT/DELETE /budgets/:id`, `POST /budgets/copy`, `GET /budgets/planner` | user |
| Goals | `GET/POST /goals`, `GET/PUT/DELETE /goals/:id`, `POST /goals/:id/contributions`, `DELETE /goals/:id/contributions/:cid` | user |
| Loans | `GET/POST /loans`, `POST /loans/calculate`, `GET/PUT/DELETE /loans/:id`, `POST /loans/:id/payments`, `DELETE /loans/:id/payments/:pid` (latest only) | user |
| Subscriptions | `GET/POST /subscriptions`, `PUT/DELETE /subscriptions/:id` | user |
| Recurring | `GET/POST /recurring`, `GET /recurring/upcoming?days=`, `POST /recurring/run`, `PUT/DELETE /recurring/:id` | user |
| Reports | `GET /reports/summary`, `GET /reports/yearly?year=`, `GET /reports/transactions`, `GET /reports/export.csv` (all take `from,to`) | user |
| Insights | `GET /insights` | user |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id` | signed in |
| Admin | `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `PATCH /admin/users/:id/role`, `GET /admin/audit` | admin |

A Postman collection is in `docs/postman_collection.json`.

## 7. Key design decisions

- **Money is never a float.** Every monetary column is `DECIMAL(12,2)`. mysql2 returns decimals as strings, and all arithmetic goes through `server/utils/money.js`, which works in BigInt paise. The UI formats the strings directly with `Intl.NumberFormat`.
- **Account balances are derived**, not stored: `opening_balance + income − expense ± transfers` (view `v_account_balances`). They can never drift out of sync.
- **Every user-owned table has `user_id`**, so every query can be scoped to the authenticated user.
- **Duplicate alerts are prevented in the database**: budgets record `alert_80_sent_at` / `alert_100_sent_at`, and notifications have a unique `(user_id, dedupe_key)`.
- **Token storage**: the JWT lives in an httpOnly cookie, so page scripts (and any XSS) cannot read it. SameSite=Strict plus an `Origin` check on state-changing requests protects against CSRF. The user's status and role are re-read from the database on every request, so disabling a user takes effect immediately.
- **Scheduler**: recurring rules, subscription auto-posting, loan auto-pay and reminders run in-process (at startup, hourly and when a user logs in). Each rule is claimed with `SELECT … FOR UPDATE`, so a posting cannot be duplicated even if two runs overlap.
- **Insights are explainable**: the health score is a weighted sum of five shown components; anomalies use mean + 2σ (≥ 30 data points) or Q3 + 1.5·IQR; the forecast uses weighted averages (3–5 months of history) or linear regression (6+).
- **Security baseline**: Helmet headers, strict CORS, rate limiting, JSON body size limits, parameterized queries only (`multipleStatements` off in the API pool), production refuses to start without a strong `JWT_SECRET`.
- **Sessions and passwords**: session tokens carry a fingerprint of the current password, so changing or resetting it signs out every other session; failed sign-ins are limited per account as well as per IP.
- **Local-only development aids**: reset links in API responses, stack traces, relaxed rate limits and the public demo passwords only work for requests made on the host machine, so a dev server reached through a proxy or tunnel does not leak them.
- **Timestamps in UTC**: every database session runs with `time_zone = '+00:00'`, matching how the API reads `DATETIME` values.

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| `Access denied for user 'root'@'localhost'` | Your root user may use socket auth (common on Linux/MariaDB). Create the `finance_app` user above. |
| Status page shows "Cannot reach the server" | Start the API with `npm run dev:server`. |
| Emails do not arrive | Run `npm run email:check -- you@gmail.com`; on Render, look for the `Email service ready` or `Email will not be delivered` line in the logs. Set `BREVO_API_KEY` and `MAIL_FROM` (see `.env.example`), and turn off API IP blocking in Brevo under Security → Authorized IPs, because Render's outbound IPs are shared and can change. |
| Database shows "Unreachable" | Check `DB_*` values in `.env`, then `npm run db:check`. |
| `ER_CANNOT_ADD_FOREIGN` when loading an old schema | Use the current `database/schema.sql` (generated columns are VIRTUAL, which MySQL 8 requires for cascading foreign keys) and run `npm run db:setup -- --force`. |
| Port 5000 in use (macOS AirPlay) | Set `PORT=5050` in `.env` and start the client with `VITE_API_PROXY_TARGET=http://localhost:5050 npm run dev:client`. |

## Disclaimer

Financial insights in this application are **informational only. Not financial advice.**
