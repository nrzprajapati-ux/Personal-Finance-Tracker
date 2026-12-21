/** API route registry — everything is mounted under /api. */
import { Router } from 'express';
import healthRoutes from './health.routes.js';
import { authRouter, profileRouter } from './auth.routes.js';
import {
  categoryRouter, accountRouter, transactionRouter, attachmentRouter, dashboardRouter, budgetRouter, goalRouter,
  loanRouter, subscriptionRouter, recurringRouter, reportRouter, insightsRouter, notificationRouter,
} from './finance.routes.js';
import adminRoutes from './admin.routes.js';

const router = Router();
router.use('/health', healthRoutes);
router.use('/auth', authRouter);
router.use('/profile', profileRouter);
router.use('/categories', categoryRouter);
router.use('/accounts', accountRouter);
router.use('/transactions', transactionRouter);
router.use('/attachments', attachmentRouter);
router.use('/dashboard', dashboardRouter);
router.use('/budgets', budgetRouter);
router.use('/goals', goalRouter);
router.use('/loans', loanRouter);
router.use('/subscriptions', subscriptionRouter);
router.use('/recurring', recurringRouter);
router.use('/reports', reportRouter);
router.use('/insights', insightsRouter);
router.use('/notifications', notificationRouter);
router.use('/admin', adminRoutes);
export default router;
