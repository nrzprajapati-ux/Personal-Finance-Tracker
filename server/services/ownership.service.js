/**
 * Ownership guards. Every id that arrives from a client is checked against
 * the authenticated user before it is written anywhere, so one user can never
 * attach their data to another user's account or category.
 */
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

export async function getOwnedAccount(userId, accountId, { allowArchived = false, field = 'account_id' } = {}) {
  const [acc] = await query('SELECT * FROM accounts WHERE id = ? AND user_id = ?', [accountId, userId]);
  if (!acc) throw ApiError.badRequest('Account not found', { [field]: 'Choose one of your accounts' });
  if (acc.is_archived && !allowArchived) throw ApiError.badRequest('This account is archived', { [field]: 'This account is archived' });
  return acc;
}

export async function getUsableCategory(userId, categoryId, expectedType, field = 'category_id') {
  if (!categoryId) return null;
  const [cat] = await query('SELECT * FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)', [categoryId, userId]);
  if (!cat) throw ApiError.badRequest('Category not found', { [field]: 'Choose a valid category' });
  if (expectedType && cat.type !== expectedType) {
    throw ApiError.badRequest(`Pick an ${expectedType} category`, { [field]: `Pick an ${expectedType} category` });
  }
  return cat;
}

/** Find a row in a user-owned table or throw 404. Table names are fixed by callers. */
export async function findOwned(table, id, userId, label = 'Record') {
  const [row] = await query(`SELECT * FROM \`${table}\` WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!row) throw ApiError.notFound(`${label} not found`);
  return row;
}

/** System category id by name (used for EMI and subscription postings). */
export async function systemCategoryId(name, type) {
  const [row] = await query('SELECT id FROM categories WHERE user_id IS NULL AND name = ? AND type = ?', [name, type]);
  return row?.id ?? null;
}
