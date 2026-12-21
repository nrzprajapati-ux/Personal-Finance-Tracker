-- =====================================================================
--  Personal Finance Tracker — MySQL schema
--  Target: MySQL 8.0+ (also verified on MariaDB 10.11)
--  Conventions:
--    * All money columns are DECIMAL(12,2). No FLOAT/DOUBLE anywhere.
--    * Every user-owned table carries user_id so every query can be
--      scoped to the authenticated user.
--    * utf8mb4 everywhere; InnoDB for foreign keys and transactions.
-- =====================================================================

DROP DATABASE IF EXISTS finance_tracker;
CREATE DATABASE finance_tracker
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE finance_tracker;

SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- 1. users
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id              INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  name            VARCHAR(100)     NOT NULL,
  email           VARCHAR(191)     NOT NULL,
  password_hash   VARCHAR(255)     NOT NULL,
  role            ENUM('user','admin')        NOT NULL DEFAULT 'user',
  status          ENUM('active','disabled')   NOT NULL DEFAULT 'active',
  currency        CHAR(3)          NOT NULL DEFAULT 'INR',
  theme           ENUM('light','dark','system') NOT NULL DEFAULT 'system',
  monthly_income_target DECIMAL(12,2) NULL,
  last_login_at   DATETIME         NULL,
  created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_status (role, status)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. password_resets  (only a SHA-256 hash of the token is stored)
-- ---------------------------------------------------------------------
CREATE TABLE password_resets (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  token_hash  CHAR(64)     NOT NULL,
  expires_at  DATETIME     NOT NULL,
  used_at     DATETIME     NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_password_resets_token (token_hash),
  KEY idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. categories  (user_id NULL = system default shared by everyone)
-- ---------------------------------------------------------------------
CREATE TABLE categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NULL,
  name        VARCHAR(60)  NOT NULL,
  type        ENUM('income','expense') NOT NULL,
  icon        VARCHAR(40)  NOT NULL DEFAULT 'circle',
  color       CHAR(7)      NOT NULL DEFAULT '#64748B',
  is_system   TINYINT(1)   NOT NULL DEFAULT 0,
  owner_key   INT UNSIGNED AS (IFNULL(user_id, 0)) VIRTUAL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_owner_name_type (owner_key, name, type),
  KEY idx_categories_user_type (user_id, type),
  CONSTRAINT fk_categories_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. accounts  (current balance is derived — see v_account_balances)
-- ---------------------------------------------------------------------
CREATE TABLE accounts (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id          INT UNSIGNED NOT NULL,
  name             VARCHAR(80)  NOT NULL,
  type             ENUM('cash','bank','upi','card','wallet') NOT NULL,
  institution      VARCHAR(80)  NULL,
  last4            CHAR(4)      NULL,
  opening_balance  DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_limit     DECIMAL(12,2) NULL,
  is_savings       TINYINT(1)   NOT NULL DEFAULT 0,
  color            CHAR(7)      NOT NULL DEFAULT '#0EA5E9',
  is_archived      TINYINT(1)   NOT NULL DEFAULT 0,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_user_name (user_id, name),
  KEY idx_accounts_user_type (user_id, type),
  CONSTRAINT fk_accounts_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. recurring_rules  (salary, rent, EMI and other schedules)
-- ---------------------------------------------------------------------
CREATE TABLE recurring_rules (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED NOT NULL,
  account_id      INT UNSIGNED NOT NULL,
  category_id     INT UNSIGNED NULL,
  type            ENUM('income','expense') NOT NULL,
  amount          DECIMAL(12,2) NOT NULL,
  description     VARCHAR(160) NOT NULL,
  frequency       ENUM('daily','weekly','monthly','yearly') NOT NULL DEFAULT 'monthly',
  interval_count  TINYINT UNSIGNED NOT NULL DEFAULT 1,
  start_date      DATE NOT NULL,
  end_date        DATE NULL,
  next_run_date   DATE NOT NULL,
  auto_post       TINYINT(1) NOT NULL DEFAULT 1,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  last_run_at     DATETIME NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_recurring_due (is_active, next_run_date),
  KEY idx_recurring_user (user_id),
  CONSTRAINT chk_recurring_amount CHECK (amount > 0),
  CONSTRAINT chk_recurring_interval CHECK (interval_count >= 1),
  CONSTRAINT fk_recurring_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_recurring_account FOREIGN KEY (account_id)
    REFERENCES accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_recurring_category FOREIGN KEY (category_id)
    REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. transactions
--    type = income | expense : account_id is the affected account
--    type = transfer         : account_id -> to_account_id
-- ---------------------------------------------------------------------
CREATE TABLE transactions (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            INT UNSIGNED NOT NULL,
  account_id         INT UNSIGNED NOT NULL,
  to_account_id      INT UNSIGNED NULL,
  category_id        INT UNSIGNED NULL,
  recurring_rule_id  INT UNSIGNED NULL,
  type               ENUM('income','expense','transfer') NOT NULL,
  amount             DECIMAL(12,2) NOT NULL,
  txn_date           DATE NOT NULL,
  description        VARCHAR(160) NOT NULL,
  notes              TEXT NULL,
  payment_method     VARCHAR(30) NULL,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_txn_user_date (user_id, txn_date),
  KEY idx_txn_user_type_date (user_id, type, txn_date),
  KEY idx_txn_user_category (user_id, category_id),
  KEY idx_txn_account (account_id),
  KEY idx_txn_to_account (to_account_id),
  KEY idx_txn_recurring (recurring_rule_id),
  FULLTEXT KEY ft_txn_description (description, notes),
  CONSTRAINT chk_txn_amount CHECK (amount > 0),
  CONSTRAINT chk_txn_transfer CHECK (
    (type = 'transfer' AND to_account_id IS NOT NULL AND to_account_id <> account_id)
    OR (type <> 'transfer' AND to_account_id IS NULL)
  ),
  CONSTRAINT fk_txn_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_txn_account FOREIGN KEY (account_id)
    REFERENCES accounts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_txn_to_account FOREIGN KEY (to_account_id)
    REFERENCES accounts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_txn_category FOREIGN KEY (category_id)
    REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_txn_recurring FOREIGN KEY (recurring_rule_id)
    REFERENCES recurring_rules(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. budgets  (category_id NULL = overall monthly budget)
--    alert_80_sent_at / alert_100_sent_at prevent duplicate alerts
-- ---------------------------------------------------------------------
CREATE TABLE budgets (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            INT UNSIGNED NOT NULL,
  category_id        INT UNSIGNED NULL,
  period_month       DATE NOT NULL,              -- always the 1st of the month
  amount             DECIMAL(12,2) NOT NULL,
  alert_threshold    TINYINT UNSIGNED NOT NULL DEFAULT 80,
  alert_80_sent_at   DATETIME NULL,
  alert_100_sent_at  DATETIME NULL,
  category_key       INT UNSIGNED AS (IFNULL(category_id, 0)) VIRTUAL,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_budgets_user_cat_month (user_id, category_key, period_month),
  KEY idx_budgets_user_month (user_id, period_month),
  CONSTRAINT chk_budget_amount CHECK (amount > 0),
  CONSTRAINT chk_budget_threshold CHECK (alert_threshold BETWEEN 1 AND 100),
  CONSTRAINT chk_budget_period CHECK (DAYOFMONTH(period_month) = 1),
  CONSTRAINT fk_budgets_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_budgets_category FOREIGN KEY (category_id)
    REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. savings_goals
-- ---------------------------------------------------------------------
CREATE TABLE savings_goals (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        INT UNSIGNED NOT NULL,
  account_id     INT UNSIGNED NULL,
  name           VARCHAR(100) NOT NULL,
  target_amount  DECIMAL(12,2) NOT NULL,
  target_date    DATE NULL,
  icon           VARCHAR(40) NOT NULL DEFAULT 'piggy-bank',
  color          CHAR(7) NOT NULL DEFAULT '#14B8A6',
  status         ENUM('active','completed','archived') NOT NULL DEFAULT 'active',
  completed_at   DATETIME NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_goals_user_status (user_id, status),
  CONSTRAINT chk_goal_target CHECK (target_amount > 0),
  CONSTRAINT fk_goals_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_goals_account FOREIGN KEY (account_id)
    REFERENCES accounts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. goal_contributions
-- ---------------------------------------------------------------------
CREATE TABLE goal_contributions (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  goal_id         INT UNSIGNED NOT NULL,
  user_id         INT UNSIGNED NOT NULL,
  transaction_id  INT UNSIGNED NULL,
  amount          DECIMAL(12,2) NOT NULL,
  contributed_on  DATE NOT NULL,
  note            VARCHAR(160) NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_contrib_goal_date (goal_id, contributed_on),
  KEY idx_contrib_user (user_id),
  CONSTRAINT chk_contrib_amount CHECK (amount > 0),
  CONSTRAINT fk_contrib_goal FOREIGN KEY (goal_id)
    REFERENCES savings_goals(id) ON DELETE CASCADE,
  CONSTRAINT fk_contrib_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_contrib_txn FOREIGN KEY (transaction_id)
    REFERENCES transactions(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 10. subscriptions
-- ---------------------------------------------------------------------
CREATE TABLE subscriptions (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id               INT UNSIGNED NOT NULL,
  account_id            INT UNSIGNED NULL,
  category_id           INT UNSIGNED NULL,
  recurring_rule_id     INT UNSIGNED NULL,
  name                  VARCHAR(100) NOT NULL,
  amount                DECIMAL(12,2) NOT NULL,
  billing_cycle         ENUM('weekly','monthly','quarterly','yearly') NOT NULL DEFAULT 'monthly',
  next_billing_date     DATE NOT NULL,
  reminder_days_before  TINYINT UNSIGNED NOT NULL DEFAULT 3,
  status                ENUM('active','paused','cancelled') NOT NULL DEFAULT 'active',
  last_reminded_for     DATE NULL,                -- billing date last reminded about
  created_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_subs_user_status (user_id, status),
  KEY idx_subs_next_billing (status, next_billing_date),
  CONSTRAINT chk_subs_amount CHECK (amount > 0),
  CONSTRAINT fk_subs_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_subs_account FOREIGN KEY (account_id)
    REFERENCES accounts(id) ON DELETE SET NULL,
  CONSTRAINT fk_subs_category FOREIGN KEY (category_id)
    REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_subs_rule FOREIGN KEY (recurring_rule_id)
    REFERENCES recurring_rules(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 11. loans
--     annual_interest_rate is a percentage, e.g. 9.50 = 9.5% p.a.
-- ---------------------------------------------------------------------
CREATE TABLE loans (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id               INT UNSIGNED NOT NULL,
  account_id            INT UNSIGNED NULL,
  recurring_rule_id     INT UNSIGNED NULL,          -- rule that auto-posts the EMI
  name                  VARCHAR(100) NOT NULL,
  lender                VARCHAR(100) NULL,
  loan_type             ENUM('home','car','personal','education','other') NOT NULL DEFAULT 'other',
  principal             DECIMAL(12,2) NOT NULL,
  annual_interest_rate  DECIMAL(5,2)  NOT NULL,
  tenure_months         SMALLINT UNSIGNED NOT NULL,
  emi_amount            DECIMAL(12,2) NOT NULL,
  start_date            DATE NOT NULL,
  emi_day               TINYINT UNSIGNED NOT NULL DEFAULT 5,
  status                ENUM('active','closed') NOT NULL DEFAULT 'active',
  last_reminded_for     DATE NULL,
  created_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_loans_user_status (user_id, status),
  CONSTRAINT chk_loan_principal CHECK (principal > 0),
  CONSTRAINT chk_loan_rate CHECK (annual_interest_rate >= 0 AND annual_interest_rate <= 60),
  CONSTRAINT chk_loan_tenure CHECK (tenure_months BETWEEN 1 AND 480),
  CONSTRAINT chk_loan_emi_day CHECK (emi_day BETWEEN 1 AND 28),
  CONSTRAINT fk_loans_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_loans_account FOREIGN KEY (account_id)
    REFERENCES accounts(id) ON DELETE SET NULL,
  CONSTRAINT fk_loans_rule FOREIGN KEY (recurring_rule_id)
    REFERENCES recurring_rules(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 12. loan_payments
-- ---------------------------------------------------------------------
CREATE TABLE loan_payments (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  loan_id              INT UNSIGNED NOT NULL,
  user_id              INT UNSIGNED NOT NULL,
  transaction_id       INT UNSIGNED NULL,
  payment_date         DATE NOT NULL,
  amount               DECIMAL(12,2) NOT NULL,
  principal_component  DECIMAL(12,2) NOT NULL,
  interest_component   DECIMAL(12,2) NOT NULL,
  balance_after        DECIMAL(12,2) NOT NULL,
  is_prepayment        TINYINT(1) NOT NULL DEFAULT 0,
  created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_loan_payments_loan_date (loan_id, payment_date),
  KEY idx_loan_payments_user (user_id),
  CONSTRAINT chk_lp_amount CHECK (amount > 0),
  CONSTRAINT chk_lp_split CHECK (principal_component + interest_component = amount),
  CONSTRAINT chk_lp_balance CHECK (balance_after >= 0),
  CONSTRAINT fk_lp_loan FOREIGN KEY (loan_id)
    REFERENCES loans(id) ON DELETE CASCADE,
  CONSTRAINT fk_lp_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_lp_txn FOREIGN KEY (transaction_id)
    REFERENCES transactions(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 13. notifications  (dedupe_key stops duplicate alerts per period)
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED NOT NULL,
  type            ENUM('budget_alert','emi_reminder','subscription_reminder','goal','system') NOT NULL,
  severity        ENUM('info','warning','danger','success') NOT NULL DEFAULT 'info',
  title           VARCHAR(140) NOT NULL,
  message         VARCHAR(500) NOT NULL,
  link            VARCHAR(200) NULL,
  reference_type  VARCHAR(40)  NULL,
  reference_id    INT UNSIGNED NULL,
  dedupe_key      VARCHAR(120) NULL,
  is_read         TINYINT(1)   NOT NULL DEFAULT 0,
  read_at         DATETIME     NULL,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notifications_dedupe (user_id, dedupe_key),
  KEY idx_notifications_user_read (user_id, is_read, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 14. audit_log  (security-relevant events; never financial detail)
-- ---------------------------------------------------------------------
CREATE TABLE audit_log (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NULL,
  action       VARCHAR(60)  NOT NULL,
  entity_type  VARCHAR(40)  NULL,
  entity_id    INT UNSIGNED NULL,
  ip_address   VARCHAR(45)  NULL,
  user_agent   VARCHAR(255) NULL,
  metadata     JSON         NULL,
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_user_date (user_id, created_at),
  KEY idx_audit_action (action),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 15. attachments  (receipts linked to transactions)
-- ---------------------------------------------------------------------
CREATE TABLE attachments (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED NOT NULL,
  transaction_id  INT UNSIGNED NOT NULL,
  original_name   VARCHAR(255) NOT NULL,
  stored_name     VARCHAR(255) NOT NULL,
  mime_type       VARCHAR(100) NOT NULL,
  size_bytes      INT UNSIGNED NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_attachments_stored (stored_name),
  KEY idx_attachments_txn (transaction_id),
  KEY idx_attachments_user (user_id),
  CONSTRAINT chk_attachment_size CHECK (size_bytes <= 5242880),
  CONSTRAINT fk_attachments_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_attachments_txn FOREIGN KEY (transaction_id)
    REFERENCES transactions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
--  Views
-- =====================================================================

-- Current balance per account = opening + income - expense
--                              + transfers in - transfers out
CREATE OR REPLACE VIEW v_account_balances AS
SELECT
  a.id   AS account_id,
  a.user_id,
  a.name,
  a.type,
  a.is_savings,
  a.opening_balance,
  a.opening_balance
    + COALESCE(SUM(CASE WHEN t.type = 'income'   AND t.account_id    = a.id THEN t.amount END), 0)
    - COALESCE(SUM(CASE WHEN t.type = 'expense'  AND t.account_id    = a.id THEN t.amount END), 0)
    + COALESCE(SUM(CASE WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount END), 0)
    - COALESCE(SUM(CASE WHEN t.type = 'transfer' AND t.account_id    = a.id THEN t.amount END), 0)
    AS current_balance
FROM accounts a
LEFT JOIN transactions t
  ON t.user_id = a.user_id
 AND (t.account_id = a.id OR t.to_account_id = a.id)
GROUP BY a.id, a.user_id, a.name, a.type, a.is_savings, a.opening_balance;

-- Monthly income / expense totals per user (transfers excluded)
CREATE OR REPLACE VIEW v_monthly_summary AS
SELECT
  user_id,
  DATE_FORMAT(txn_date, '%Y-%m-01') AS month_start,
  SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END) AS total_income,
  SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS total_expense,
  COUNT(*) AS txn_count
FROM transactions
WHERE type IN ('income','expense')
GROUP BY user_id, DATE_FORMAT(txn_date, '%Y-%m-01');
