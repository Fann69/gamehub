const database = require('../config/database');
const { generateSlug } = require('../utils/slug');

const VALID_STATUSES = ['ACTIVE', 'INACTIVE'];
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function cleanText(value) {
  return String(value ?? '').trim();
}

function parseId(value) {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_LIMIT));
  return { page, limit, offset: (page - 1) * limit };
}

function validatePayload(body) {
  const name = cleanText(body.name);
  const description = cleanText(body.description);
  if (name.length < 2 || name.length > 100) return { error: 'Nama kategori harus 2 sampai 100 karakter' };
  if (description.length > 500) return { error: 'Deskripsi maksimal 500 karakter' };
  const slug = generateSlug(name);
  if (!slug) return { error: 'Nama kategori tidak menghasilkan slug yang valid' };
  return { name, description: description || null, slug };
}

function normalizeCategory(row) {
  return {
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status,
    total_games: Number(row.total_games || 0),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function handleDatabaseError(error, res, fallback) {
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Kategori sudah tersedia.' });
  console.error(fallback, error.message);
  return res.status(500).json({ success: false, message: fallback });
}

async function findCategory(id) {
  const [rows] = await database.execute(
    `SELECT c.id, c.name, c.slug, c.description, c.status,
            COUNT(g.id) AS total_games,
            DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(c.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
     FROM categories c
     LEFT JOIN games g ON g.category_id = c.id
     WHERE c.id = ?
     GROUP BY c.id, c.name, c.slug, c.description, c.status, c.created_at, c.updated_at
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function ensureUniqueCategory(name, slug, excludeId = null) {
  const params = [name, slug];
  let exclusion = '';
  if (excludeId) { exclusion = ' AND id <> ?'; params.push(excludeId); }
  const [rows] = await database.execute(
    `SELECT id FROM categories
     WHERE (LOWER(name) = LOWER(?) OR slug = ?)${exclusion}
     LIMIT 1`,
    params
  );
  return rows[0] || null;
}

async function listCategories(req, res) {
  const { page, limit, offset } = parsePagination(req.query);
  const search = cleanText(req.query.search);
  const status = cleanText(req.query.status);
  if (status && !VALID_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Status tidak valid' });

  const conditions = [];
  const params = [];
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(c.name LIKE ? OR c.slug LIKE ? OR c.description LIKE ?)');
    params.push(pattern, pattern, pattern);
  }
  if (status) { conditions.push('c.status = ?'); params.push(status); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  try {
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM categories c ${where}`, params);
    const [rows] = await database.execute(
      `SELECT c.id, c.name, c.slug, c.description, c.status,
              COUNT(g.id) AS total_games,
              DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(c.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
       FROM categories c
       LEFT JOIN games g ON g.category_id = c.id
       ${where}
       GROUP BY c.id, c.name, c.slug, c.description, c.status, c.created_at, c.updated_at
       ORDER BY c.name ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map(normalizeCategory), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil daftar kategori');
  }
}

async function listPublicCategories(req, res) {
  try {
    const [rows] = await database.execute(
      `SELECT id, name, slug
       FROM categories
       WHERE status = 'ACTIVE'
       ORDER BY name ASC`
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil kategori aktif');
  }
}

async function getCategory(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid' });
  try {
    const category = await findCategory(id);
    if (!category) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    return res.json({ success: true, data: normalizeCategory(category) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil detail kategori');
  }
}

async function createCategory(req, res) {
  const payload = validatePayload(req.body);
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });
  try {
    if (await ensureUniqueCategory(payload.name, payload.slug)) return res.status(409).json({ success: false, message: 'Kategori sudah tersedia.' });
    const [result] = await database.execute(
      `INSERT INTO categories (name, slug, description, status) VALUES (?, ?, ?, 'ACTIVE')`,
      [payload.name, payload.slug, payload.description]
    );
    return res.status(201).json({ success: true, message: 'Kategori berhasil dibuat', data: await findCategory(result.insertId) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal membuat kategori');
  }
}

async function updateCategory(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid' });
  const payload = validatePayload(req.body);
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });
  try {
    if (!await findCategory(id)) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    if (await ensureUniqueCategory(payload.name, payload.slug, id)) return res.status(409).json({ success: false, message: 'Kategori sudah tersedia.' });
    await database.execute(
      'UPDATE categories SET name = ?, slug = ?, description = ? WHERE id = ?',
      [payload.name, payload.slug, payload.description, id]
    );
    return res.json({ success: true, message: 'Kategori berhasil diperbarui', data: await findCategory(id) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal memperbarui kategori');
  }
}

async function updateCategoryStatus(req, res) {
  const id = parseId(req.params.id);
  const status = cleanText(req.body.status);
  if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid' });
  if (!VALID_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Status tidak valid' });
  try {
    const [result] = await database.execute('UPDATE categories SET status = ? WHERE id = ?', [status, id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    return res.json({ success: true, message: 'Status kategori berhasil diperbarui', data: await findCategory(id) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengubah status kategori');
  }
}

async function deleteCategory(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid' });
  try {
    const [rows] = await database.execute('SELECT COUNT(*) AS total_games FROM games WHERE category_id = ?', [id]);
    if (!await findCategory(id)) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    if (Number(rows[0]?.total_games || 0) > 0) return res.status(409).json({ success: false, message: 'Kategori masih digunakan oleh game dan tidak dapat dihapus.' });
    await database.execute('DELETE FROM categories WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Kategori berhasil dihapus' });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal menghapus kategori');
  }
}

async function validateActiveCategory(categoryId) {
  const id = parseId(categoryId);
  if (!id) return null;
  const [rows] = await database.execute(
    "SELECT id, name, slug FROM categories WHERE id = ? AND status = 'ACTIVE' LIMIT 1",
    [id]
  );
  return rows[0] || null;
}

module.exports = { listCategories, listPublicCategories, getCategory, createCategory, updateCategory, updateCategoryStatus, deleteCategory, validateActiveCategory };
