# Database Reference

Engine: InnoDB, charset `utf8mb4_unicode_ci`. All money columns are `DECIMAL(12,2)`.

## Entity relationships

```
users ─┬─< password_resets
       ├─< categories (user_id NULL = system default)
       ├─< accounts ─┬─< transactions >─ categories
       │             │        └─ to_account_id → accounts (transfers)
       ├─< recurring_rules ─< transactions (recurring_rule_id)
       ├─< budgets >─ categories (NULL = overall budget)
       ├─< savings_goals ─< goal_contributions >─ transactions
       ├─< subscriptions >─ recurring_rules
       ├─< loans ─< loan_payments >─ transactions
       │     └─ recurring_rule_id → recurring_rules (auto-pay)
       ├─< notifications
       ├─< attachments >─ transactions
       └─< audit_log (SET NULL on user delete)
```

## Tables

| Table | Purpose | Notable constraints |
|---|---|---|
| `users` | Accounts for users and admins | unique email; role `user/admin`; status `active/disabled` |
| `password_resets` | Reset tokens (SHA-256 hash only) | unique token_hash; expiry; single use via `used_at` |
| `categories` | Income/expense categories | unique (owner, name, type) via VIRTUAL generated `owner_key` |
| `accounts` | Cash, bank, UPI, card, wallet | unique (user, name); opening balance; optional credit limit |
| `transactions` | Income, expense, transfer | `amount > 0`; transfers need a different `to_account_id`; FULLTEXT on description/notes |
| `recurring_rules` | Salary, rent, EMI and other schedules | frequency + interval; `next_run_date` index |
| `budgets` | Monthly overall/category budgets | unique (user, category, month) via VIRTUAL `category_key`; month must be the 1st; alert timestamps for dedupe |
| `savings_goals` | Targets with optional deadline | `target_amount > 0` |
| `goal_contributions` | Money put toward a goal | optional link to the transfer transaction |
| `subscriptions` | Recurring paid services | billing cycle; reminder lead days; `last_reminded_for` dedupe |
| `loans` | Loan terms and EMI | rate 0–60%; tenure 1–480 months; EMI day 1–28; optional `recurring_rule_id` (auto-pay rule, SET NULL on delete) |
| `loan_payments` | EMI/prepayment history | `principal + interest = amount`; `balance_after ≥ 0` |
| `notifications` | In-app alerts | unique (user, dedupe_key) |
| `audit_log` | Security events | JSON metadata; no financial detail |
| `attachments` | Receipt files for transactions | ≤ 5 MB; unique stored name |

## Cascade rules

- Deleting a **user** cascades to all of their data; `audit_log.user_id` becomes NULL to keep history.
- An **account** cannot be deleted while transactions reference it (`RESTRICT`). The app archives it instead (`is_archived`).
- Deleting a **category** sets `transactions.category_id` to NULL (history is kept) and deletes its budgets.
- Deleting a **goal** or **loan** deletes its contributions/payments but keeps the underlying transactions.

> Generated columns are `VIRTUAL` because MySQL 8 does not allow `ON DELETE CASCADE` foreign keys on the base columns of `STORED` generated columns.

## Views

- `v_account_balances`: current balance per account = opening + income − expense + transfers in − transfers out.
- `v_monthly_summary`: income/expense totals per user per month (transfers excluded).

## Seed snapshot (demo user, as of 2026-12-20)

| Account | Balance |
|---|---|
| HDFC Salary Account | ₹43,802.16 |
| SBI Savings | ₹2,17,284.00 |
| Cash Wallet | ₹200.00 |
| Google Pay (UPI) | ₹107.00 |
| ICICI Amazon Pay Card | −₹18,002.00 (December spend, due 12 Jan) |

Car loan: ₹6,00,000 at 9.5% for 60 months → EMI ₹12,601.12; outstanding after 7 payments ₹5,43,719.56.
