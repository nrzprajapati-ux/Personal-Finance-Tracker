/** Reusable express-validator building blocks. */
import { body, param, query } from 'express-validator';
import { isValidAmount } from '../utils/money.js';
import { isISODate } from '../utils/dates.js';

export const idParam = (name = 'id') =>
  param(name).isInt({ min: 1 }).withMessage('Invalid id').toInt();

/** Money: accepts "1234.5" or 1234.5, normalised to a string; > 0 unless allowZero. */
export const money = (field, { optional = false, allowZero = false, location = body } = {}) => {
  let chain = location(field);
  chain = optional ? chain.optional({ values: 'null' }) : chain.exists({ values: 'falsy' }).withMessage('Amount is required').bail();
  return chain
    .customSanitizer((v) => (typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(/,/g, '') : v))
    .custom((v) => isValidAmount(v, { allowZero }))
    .withMessage(allowZero ? 'Enter an amount of 0 or more (max 2 decimals)' : 'Enter an amount greater than 0 (max 2 decimals)');
};

export const isoDate = (field, { optional = false, location = body } = {}) => {
  let chain = location(field);
  chain = optional ? chain.optional({ values: 'falsy' }) : chain.exists({ values: 'falsy' }).withMessage('Date is required').bail();
  return chain.custom(isISODate).withMessage('Use a valid date (YYYY-MM-DD)');
};

export const monthQuery = (field = 'month') =>
  query(field).optional({ values: 'falsy' }).matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Use YYYY-MM');

export const text = (field, { max, min = 1, optional = false } = {}) => {
  let chain = body(field);
  chain = optional ? chain.optional({ values: 'null' }) : chain.exists({ values: 'falsy' }).withMessage('This field is required').bail();
  return chain.isString().withMessage('Must be text').trim()
    .isLength({ min: optional ? 0 : min, max }).withMessage(`Must be ${optional ? 'at most' : `${min}–`}${max} characters`);
};

export const optionalId = (field) =>
  body(field).optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid selection').toInt();

export const requiredId = (field, message = 'Please make a selection') =>
  body(field).exists({ values: 'falsy' }).withMessage(message).bail().isInt({ min: 1 }).withMessage(message).toInt();

export const color = (field) =>
  body(field).optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Use a hex colour like #3B82F6');

export const bool = (field) => body(field).optional().isBoolean().withMessage('Must be true or false').toBoolean();

export const oneOf = (field, values, { optional = false } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional({ values: 'null' });
  return chain.isIn(values).withMessage(`Must be one of: ${values.join(', ')}`);
};

/** Password policy: 8–72 chars (bcrypt limit), upper, lower, digit. */
export const password = (field = 'password') =>
  body(field)
    .isString().withMessage('Password is required')
    .isLength({ min: 8, max: 72 }).withMessage('Password must be 8–72 characters')
    .matches(/[a-z]/).withMessage('Include a lowercase letter')
    .matches(/[A-Z]/).withMessage('Include an uppercase letter')
    .matches(/\d/).withMessage('Include a number');

export const email = (field = 'email') =>
  body(field).isString().withMessage('Email is required').trim().toLowerCase()
    .isEmail().withMessage('Enter a valid email address').isLength({ max: 191 });

export const pagination = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

export function pageParams(req, defaultLimit = 20) {
  const page = Number(req.query.page) || 1;
  const limit = Math.min(Number(req.query.limit) || defaultLimit, 100);
  return { page, limit, offset: (page - 1) * limit };
}
