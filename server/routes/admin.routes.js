import { Router } from 'express';
import { body, query as q } from 'express-validator';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParam, pagination } from '../validators/common.js';
import * as admin from '../controllers/admin.controller.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

router.get('/stats', admin.stats);
router.get('/users', validate([...pagination, q('q').optional().isString().isLength({ max: 100 })]), admin.listUsers);
router.patch('/users/:id/status', validate([idParam(), body('status').isIn(['active', 'disabled']).withMessage('Invalid status')]), admin.setStatus);
router.patch('/users/:id/role', validate([idParam(), body('role').isIn(['user', 'admin']).withMessage('Invalid role')]), admin.setRole);
router.get('/audit', validate([...pagination, q('action').optional().isString().isLength({ max: 60 })]), admin.auditLog);

export default router;
