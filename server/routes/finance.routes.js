/**
 * Routers for every user-owned module. Each one requires authentication;
 * controllers scope every query to req.user.id.
 */
import { Router } from 'express';
import { body, query as q } from 'express-validator';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { receiptUpload } from '../middleware/upload.js';
import {
  idParam, money, isoDate, monthQuery, text, optionalId, requiredId, color, bool, oneOf, pagination,
} from '../validators/common.js';
import * as categories from '../controllers/category.controller.js';
import * as accounts from '../controllers/account.controller.js';
import * as txns from '../controllers/transaction.controller.js';
import * as dashboard from '../controllers/dashboard.controller.js';
import * as budgets from '../controllers/budget.controller.js';
import * as goals from '../controllers/goal.controller.js';
import * as loans from '../controllers/loan.controller.js';
import * as subs from '../controllers/subscription.controller.js';
import * as recurring from '../controllers/recurring.controller.js';
import * as reports from '../controllers/report.controller.js';
import * as insights from '../controllers/insights.controller.js';
import * as notifications from '../controllers/notification.controller.js';

const user = () => {
  const r = Router();
  r.use(requireAuth, requireRole('user'));
  return r;
};

// ---------------------------------------------------------------- categories
export const categoryRouter = user();
const icon = body('icon').optional().isString().matches(/^[a-z0-9-]{1,40}$/).withMessage('Invalid icon');
categoryRouter.get('/', categories.listCategories);
categoryRouter.post('/', validate([text('name', { max: 60 }), oneOf('type', ['income', 'expense']), icon, color('color')]), categories.createCategory);
categoryRouter.put('/:id', validate([idParam(), text('name', { max: 60, optional: true }), icon, color('color')]), categories.updateCategory);
categoryRouter.delete('/:id', validate([idParam()]), categories.deleteCategory);

// ------------------------------------------------------------------ accounts
export const accountRouter = user();
const accountFields = (optional) => [
  text('name', { max: 80, optional }),
  oneOf('type', ['cash', 'bank', 'upi', 'card', 'wallet'], { optional }),
  text('institution', { max: 80, optional: true }),
  body('last4').optional({ values: 'falsy' }).matches(/^\d{4}$/).withMessage('Enter the last 4 digits'),
  body('opening_balance').optional({ values: 'null' })
    .customSanitizer((v) => (typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(/,/g, '') : v))
    .matches(/^-?\d{1,10}(\.\d{1,2})?$/).withMessage('Enter a valid balance (max 2 decimals)'),
  money('credit_limit', { optional: true }),
  bool('is_savings'), color('color'),
];
accountRouter.get('/', accounts.listAccounts);
accountRouter.post('/transfer', validate([
  requiredId('from_account_id', 'Choose the source account'), requiredId('to_account_id', 'Choose the destination account'),
  money('amount'), isoDate('txn_date', { optional: true }), text('description', { max: 160, optional: true }), text('notes', { max: 1000, optional: true }),
]), accounts.transfer);
accountRouter.get('/:id', validate([idParam()]), accounts.getAccount);
accountRouter.post('/', validate(accountFields(false)), accounts.createAccount);
accountRouter.put('/:id', validate([idParam(), ...accountFields(true), bool('is_archived')]), accounts.updateAccount);
accountRouter.delete('/:id', validate([idParam()]), accounts.deleteAccount);

// -------------------------------------------------------------- transactions
export const transactionRouter = user();
const txnFilters = [
  ...pagination,
  q('type').optional({ values: 'falsy' }).isIn(['income', 'expense', 'transfer']),
  q('account_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  q('category_id').optional({ values: 'falsy' }).custom((v) => v === 'none' || /^\d+$/.test(v)),
  isoDate('from', { optional: true, location: q }), isoDate('to', { optional: true, location: q }),
  money('min', { optional: true, location: q }), money('max', { optional: true, location: q }),
  q('q').optional().isString().isLength({ max: 100 }),
  q('sort').optional().isIn(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']),
];
const txnFields = (optional) => [
  oneOf('type', ['income', 'expense', 'transfer'], { optional }),
  optional ? optionalId('account_id') : requiredId('account_id', 'Choose an account'),
  optionalId('to_account_id'), optionalId('category_id'),
  money('amount', { optional }),
  isoDate('txn_date', { optional }),
  text('description', { max: 160, optional }),
  text('notes', { max: 1000, optional: true }),
  text('payment_method', { max: 30, optional: true }),
];
transactionRouter.get('/', validate(txnFilters), txns.listTransactions);
transactionRouter.get('/:id', validate([idParam()]), txns.getTransaction);
transactionRouter.post('/', validate(txnFields(false)), txns.createTransaction);
transactionRouter.put('/:id', validate([idParam(), ...txnFields(true)]), txns.updateTransaction);
transactionRouter.delete('/:id', validate([idParam()]), txns.deleteTransaction);
transactionRouter.post('/:id/attachments', validate([idParam()]), receiptUpload, txns.uploadAttachment);

export const attachmentRouter = user();
attachmentRouter.get('/:id', validate([idParam()]), txns.downloadAttachment);
attachmentRouter.delete('/:id', validate([idParam()]), txns.deleteAttachment);

// ----------------------------------------------------------------- dashboard
export const dashboardRouter = user();
dashboardRouter.get('/', validate([monthQuery()]), dashboard.getDashboard);

// ------------------------------------------------------------------- budgets
export const budgetRouter = user();
const threshold = body('alert_threshold').optional().isInt({ min: 1, max: 100 }).withMessage('Use a percentage from 1 to 100').toInt();
budgetRouter.get('/', validate([monthQuery()]), budgets.listBudgets);
budgetRouter.get('/planner', validate([monthQuery()]), budgets.getPlanner);
budgetRouter.post('/', validate([
  optionalId('category_id'),
  body('month').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Choose a month'),
  money('amount'), threshold,
]), budgets.createBudget);
budgetRouter.post('/copy', validate([
  body('from_month').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Choose a month'),
  body('to_month').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Choose a month'),
]), budgets.copyBudgets);
budgetRouter.put('/:id', validate([idParam(), money('amount', { optional: true }), threshold]), budgets.updateBudget);
budgetRouter.delete('/:id', validate([idParam()]), budgets.deleteBudget);

// --------------------------------------------------------------------- goals
export const goalRouter = user();
const goalFields = (optional) => [
  text('name', { max: 100, optional }), money('target_amount', { optional }),
  isoDate('target_date', { optional: true }), optionalId('account_id'), icon, color('color'),
];
goalRouter.get('/', goals.listGoals);
goalRouter.get('/:id', validate([idParam()]), goals.getGoal);
goalRouter.post('/', validate([...goalFields(false), money('initial_amount', { optional: true, allowZero: true })]), goals.createGoal);
goalRouter.put('/:id', validate([idParam(), ...goalFields(true), oneOf('status', ['active', 'completed', 'archived'], { optional: true })]), goals.updateGoal);
goalRouter.delete('/:id', validate([idParam()]), goals.deleteGoal);
goalRouter.post('/:id/contributions', validate([
  idParam(), money('amount'), isoDate('contributed_on', { optional: true }), text('note', { max: 160, optional: true }), optionalId('from_account_id'),
]), goals.addContribution);
goalRouter.delete('/:id/contributions/:cid', validate([idParam(), idParam('cid')]), goals.deleteContribution);

// --------------------------------------------------------------------- loans
export const loanRouter = user();
const rate = (optional) => {
  let c = body('annual_interest_rate');
  if (optional) c = c.optional();
  return c.customSanitizer((v) => (typeof v === 'number' ? String(v) : v))
    .matches(/^\d{1,2}(\.\d{1,2})?$/).withMessage('Enter a rate between 0 and 60 (max 2 decimals)')
    .custom((v) => Number(v) <= 60).withMessage('Rate must be 60% or less');
};
const tenure = (optional) => {
  let c = body('tenure_months');
  if (optional) c = c.optional();
  return c.isInt({ min: 1, max: 480 }).withMessage('Tenure must be 1–480 months').toInt();
};
const loanFields = (optional) => [
  text('name', { max: 100, optional }), text('lender', { max: 100, optional: true }),
  oneOf('loan_type', ['home', 'car', 'personal', 'education', 'other'], { optional: true }),
  money('principal', { optional }), rate(optional), tenure(optional), money('emi_amount', { optional: true }),
  isoDate('start_date', { optional }),
  (optional ? body('emi_day').optional() : body('emi_day')).isInt({ min: 1, max: 28 }).withMessage('EMI day must be 1–28').toInt(),
  optionalId('account_id'), bool('auto_pay'),
];
loanRouter.get('/', loans.listLoans);
loanRouter.post('/calculate', validate([money('principal'), rate(false), tenure(false)]), loans.calculate);
loanRouter.get('/:id', validate([idParam()]), loans.getLoan);
loanRouter.post('/', validate(loanFields(false)), loans.createLoan);
loanRouter.put('/:id', validate([idParam(), ...loanFields(true)]), loans.updateLoan);
loanRouter.delete('/:id', validate([idParam()]), loans.deleteLoan);
loanRouter.post('/:id/payments', validate([
  idParam(), isoDate('payment_date', { optional: true }), money('amount', { optional: true }),
  bool('is_prepayment'), optionalId('account_id'), bool('record_transaction'),
]), loans.addPayment);
loanRouter.delete('/:id/payments/:pid', validate([idParam(), idParam('pid')]), loans.deletePayment);

// ------------------------------------------------------------- subscriptions
export const subscriptionRouter = user();
const subFields = (optional) => [
  text('name', { max: 100, optional }), money('amount', { optional }),
  oneOf('billing_cycle', ['weekly', 'monthly', 'quarterly', 'yearly'], { optional }),
  isoDate('next_billing_date', { optional }),
  body('reminder_days_before').optional().isInt({ min: 0, max: 30 }).withMessage('Use 0–30 days').toInt(),
  optionalId('account_id'), optionalId('category_id'), bool('auto_post'),
];
subscriptionRouter.get('/', subs.listSubscriptions);
subscriptionRouter.post('/', validate(subFields(false)), subs.createSubscription);
subscriptionRouter.put('/:id', validate([idParam(), ...subFields(true), oneOf('status', ['active', 'paused', 'cancelled'], { optional: true })]), subs.updateSubscription);
subscriptionRouter.delete('/:id', validate([idParam()]), subs.deleteSubscription);

// ----------------------------------------------------------------- recurring
export const recurringRouter = user();
const ruleFields = (optional) => [
  oneOf('type', ['income', 'expense'], { optional }),
  optional ? optionalId('account_id') : requiredId('account_id', 'Choose an account'),
  optional ? optionalId('category_id') : requiredId('category_id', 'Choose a category'),
  money('amount', { optional }), text('description', { max: 160, optional }),
  oneOf('frequency', ['daily', 'weekly', 'monthly', 'yearly'], { optional }),
  body('interval_count').optional().isInt({ min: 1, max: 12 }).withMessage('Use 1–12').toInt(),
  isoDate('start_date', { optional }), isoDate('end_date', { optional: true }), bool('auto_post'),
];
recurringRouter.get('/', recurring.listRules);
recurringRouter.get('/upcoming', validate([q('days').optional().isInt({ min: 1, max: 90 })]), recurring.upcoming);
recurringRouter.post('/run', recurring.runNow);
recurringRouter.post('/', validate(ruleFields(false)), recurring.createRule);
recurringRouter.put('/:id', validate([idParam(), ...ruleFields(true), isoDate('next_run_date', { optional: true }), bool('is_active')]), recurring.updateRule);
recurringRouter.delete('/:id', validate([idParam()]), recurring.deleteRule);

// ------------------------------------------------------------------- reports
export const reportRouter = user();
const rangeQ = [isoDate('from', { optional: true, location: q }), isoDate('to', { optional: true, location: q })];
reportRouter.get('/summary', validate(rangeQ), reports.summary);
reportRouter.get('/transactions', validate(txnFilters), reports.transactionsForReport);
reportRouter.get('/export.csv', validate(txnFilters), reports.exportCsv);
reportRouter.get('/yearly', validate([q('year').optional().isInt({ min: 2000, max: 2100 })]), reports.yearly);

// ------------------------------------------------------------------ insights
export const insightsRouter = user();
insightsRouter.get('/', insights.getInsights);

// ------------------------------------------------------------- notifications
// Available to every signed-in role.
export const notificationRouter = Router();
notificationRouter.use(requireAuth);
notificationRouter.get('/', validate([...pagination, q('unread').optional().isIn(['true', 'false']),
  q('type').optional().isIn(['budget_alert', 'emi_reminder', 'subscription_reminder', 'goal', 'system'])]), notifications.listNotifications);
notificationRouter.get('/unread-count', notifications.unreadCount);
notificationRouter.post('/read-all', notifications.markAllRead);
notificationRouter.patch('/:id/read', validate([idParam()]), notifications.markRead);
notificationRouter.delete('/:id', validate([idParam()]), notifications.deleteNotification);
