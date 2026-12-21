import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

export async function listCategories(req, res) {
  const params = [req.user.id];
  let where = '(c.user_id IS NULL OR c.user_id = ?)';
  if (req.query.type === 'income' || req.query.type === 'expense') { where += ' AND c.type = ?'; params.push(req.query.type); }
  const rows = await query(
    `SELECT c.id, c.user_id, c.name, c.type, c.icon, c.color, c.is_system,
            (SELECT COUNT(*) FROM transactions t WHERE t.user_id = ? AND t.category_id = c.id) AS usage_count
       FROM categories c WHERE ${where}
      ORDER BY c.type, c.is_system DESC, c.name`, [req.user.id, ...params]);
  res.json({ success: true, data: rows.map((r) => ({ ...r, is_system: !!r.is_system, editable: r.user_id === req.user.id })) });
}

async function ownCategory(userId, id) {
  const [row] = await query('SELECT * FROM categories WHERE id = ?', [id]);
  if (!row || (row.user_id !== null && row.user_id !== userId)) throw ApiError.notFound('Category not found');
  if (row.user_id === null) throw ApiError.forbidden('Default categories cannot be changed');
  return row;
}

async function assertUniqueName(userId, name, type, exceptId = 0) {
  const [dup] = await query(
    'SELECT id FROM categories WHERE (user_id IS NULL OR user_id = ?) AND name = ? AND type = ? AND id <> ?',
    [userId, name, type, exceptId]);
  if (dup) throw ApiError.conflict(`A ${type} category named "${name}" already exists`);
}

export async function createCategory(req, res) {
  const { name, type, icon, color } = req.valid;
  await assertUniqueName(req.user.id, name, type);
  const result = await query(
    'INSERT INTO categories (user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, name, type, icon || 'circle', color || '#64748B']);
  const [row] = await query('SELECT * FROM categories WHERE id = ?', [result.insertId]);
  res.status(201).json({ success: true, data: row });
}

export async function updateCategory(req, res) {
  const cat = await ownCategory(req.user.id, req.params.id);
  const { name, icon, color } = req.valid;
  if (name && name !== cat.name) await assertUniqueName(req.user.id, name, cat.type, cat.id);
  await query(
    'UPDATE categories SET name = COALESCE(?, name), icon = COALESCE(?, icon), color = COALESCE(?, color) WHERE id = ? AND user_id = ?',
    [name ?? null, icon ?? null, color ?? null, cat.id, req.user.id]);
  const [row] = await query('SELECT * FROM categories WHERE id = ?', [cat.id]);
  res.json({ success: true, data: row });
}

export async function deleteCategory(req, res) {
  const cat = await ownCategory(req.user.id, req.params.id);
  // Transactions keep their history with category_id set to NULL (FK SET NULL).
  await query('DELETE FROM categories WHERE id = ? AND user_id = ?', [cat.id, req.user.id]);
  res.json({ success: true, data: { id: cat.id } });
}
