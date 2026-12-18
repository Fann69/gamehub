const database = require('../config/database');
const { createActivityLog } = require('../services/notificationService');
const Tenant = require('../models/Tenant');
const { generateSlug } = require('../utils/slug');

const VALID_STATUSES = ['ACTIVE', 'INACTIVE', 'DRAFT'];
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const PUBLIC_LIMIT = 12;
const SORTS = {
  newest: 'g.created_at DESC',
  price_asc: 'g.price ASC',
  price_desc: 'g.price DESC',
  name_asc: 'g.name ASC'
};

function text(value) { return String(value ?? '').trim(); }
function id(value) { const parsed = Number.parseInt(value, 10); return Number.isInteger(parsed) && parsed > 0 ? parsed : null; }
function number(value) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null; }
function optionalNumber(value) { return String(value ?? '').trim() === '' ? null : number(value); }
function pagination(query, defaultLimit = DEFAULT_LIMIT) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

function errorResponse(error, res, fallback) {
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Game dengan slug tersebut sudah tersedia.' });
  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') return res.status(409).json({ success: false, message: 'Game masih memiliki data terkait dan dinonaktifkan.' });
  console.error(fallback, error.message);
  return res.status(500).json({ success: false, message: fallback });
}

function gameData(row) {
  return {
    id: Number(row.id), tenant_id: Number(row.tenant_id), store_name: row.store_name,
    category_id: Number(row.category_id), category_name: row.category_name,
    name: row.name, slug: row.slug, description: row.description,
    developer: row.developer, publisher: row.publisher, platform: row.platform,
    release_date: row.release_date, price: Number(row.price || 0), discount: Number(row.discount || 0),
    stock: Number(row.stock || 0), image: row.image, status: row.status,
    average_rating: Number(row.average_rating || 0), total_reviews: Number(row.total_reviews || 0),
    created_at: row.created_at, updated_at: row.updated_at
  };
}

const gameSelect = `
  SELECT g.id, g.tenant_id, t.store_name, g.category_id, c.name AS category_name,
         g.name, g.slug, g.description, g.developer, g.publisher, g.platform,
         g.release_date, g.price, g.discount, g.stock, g.image, g.status,
         (SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) FROM reviews r WHERE r.game_id = g.id AND r.status = 'APPROVED') AS average_rating,
         (SELECT COUNT(*) FROM reviews r WHERE r.game_id = g.id AND r.status = 'APPROVED') AS total_reviews,
         DATE_FORMAT(g.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
         DATE_FORMAT(g.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
  FROM games g
  INNER JOIN tenants t ON t.id = g.tenant_id
  INNER JOIN categories c ON c.id = g.category_id`;

async function resolvedTenantId(req) {
  return req.user.role === 'STORE_ADMIN' ? Tenant.getTenantIdByUserId(req.user.userId) : null;
}

async function findGame(gameId, tenantId = null, publicOnly = false) {
  const conditions = ['g.id = ?'];
  const params = [gameId];
  if (tenantId) { conditions.push('g.tenant_id = ?'); params.push(tenantId); }
  if (publicOnly) conditions.push("g.status = 'ACTIVE' AND t.status = 'ACTIVE' AND c.status = 'ACTIVE'");
  const [rows] = await database.execute(`${gameSelect} WHERE ${conditions.join(' AND ')} LIMIT 1`, params);
  return rows[0] || null;
}

async function validateOwnership(req, gameId) {
  const tenantId = await resolvedTenantId(req);
  if (!tenantId) return { game: await findGame(gameId), tenantId: null };
  return { game: await findGame(gameId, tenantId), tenantId };
}

async function validatePayload(body, isCreate, tenantId) {
  const categoryId = id(body.category_id);
  const name = text(body.name);
  const description = text(body.description) || null;
  const developer = text(body.developer) || null;
  const publisher = text(body.publisher) || null;
  const platform = text(body.platform) || null;
  const releaseDate = text(body.release_date) || null;
  const price = number(body.price);
  const discount = number(body.discount);
  const stock = number(body.stock);
  const status = text(body.status) || 'ACTIVE';
  if (!categoryId) return { error: 'Kategori tidak valid' };
  if (!name || name.length > 180) return { error: 'Nama game wajib diisi dan maksimal 180 karakter' };
  if (description && description.length > 5000) return { error: 'Deskripsi maksimal 5000 karakter' };
  if (price === null || price < 0) return { error: 'Harga tidak valid' };
  if (discount === null || discount < 0 || discount > 100) return { error: 'Diskon harus antara 0 sampai 100' };
  if (stock === null || !Number.isInteger(stock) || stock < 0) return { error: 'Stock harus bilangan bulat minimal 0' };
  if (!VALID_STATUSES.includes(status)) return { error: 'Status game tidak valid' };
  if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) return { error: 'Tanggal rilis tidak valid' };
  const image = text(body.image) || null;
  const categoryRows = await database.execute("SELECT id FROM categories WHERE id = ? AND status = 'ACTIVE' LIMIT 1", [categoryId]);
  if (!categoryRows[0].length) return { error: 'Kategori tidak aktif dan tidak dapat digunakan.' };
  if (isCreate && !tenantId) return { error: 'Toko tidak valid' };
  return { categoryId, name, description, developer, publisher, platform, releaseDate, price, discount, stock, image, status, slug: generateSlug(name) };
}

function filterParts(query, prefix = 'g') {
  const conditions = [];
  const params = [];
  const search = text(query.search);
  if (search) { const value = `%${search}%`; conditions.push(`(${prefix}.name LIKE ? OR ${prefix}.developer LIKE ? OR ${prefix}.publisher LIKE ?` + (prefix === 'g' ? ` OR ${prefix}.slug LIKE ?)` : ')')); params.push(value, value, value); if (prefix === 'g') params.push(value); }
  const categoryId = id(query.category_id); if (categoryId) { conditions.push(`${prefix}.category_id = ?`); params.push(categoryId); }
  const status = text(query.status); if (status) { if (!VALID_STATUSES.includes(status)) return { error: 'Status game tidak valid' }; conditions.push(`${prefix}.status = ?`); params.push(status); }
  return { conditions, params };
}

async function listGames(req, res) {
  const { page, limit, offset } = pagination(req.query);
  const filters = filterParts(req.query);
  if (filters.error) return res.status(400).json({ success: false, message: filters.error });
  if (req.query.tenant_id) { const tenantId = id(req.query.tenant_id); if (!tenantId) return res.status(400).json({ success: false, message: 'Tenant tidak valid' }); filters.conditions.push('g.tenant_id = ?'); filters.params.push(tenantId); }
  const where = filters.conditions.length ? ` WHERE ${filters.conditions.join(' AND ')}` : '';
  try {
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM games g ${where}`, filters.params);
    const [rows] = await database.execute(`${gameSelect}${where} ORDER BY g.created_at DESC LIMIT ? OFFSET ?`, [...filters.params, limit, offset]);
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map(gameData), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { return errorResponse(error, res, 'Gagal mengambil daftar game'); }
}

async function listMyStoreGames(req, res) {
  const tenantId = await resolvedTenantId(req);
  if (!tenantId) return res.status(403).json({ success: false, message: 'Akun admin belum terhubung dengan toko' });
  req.query.tenant_id = String(tenantId);
  return listGames(req, res);
}

async function listPublicGames(req, res) {
  const { page, limit, offset } = pagination(req.query, PUBLIC_LIMIT);
  const filters = filterParts(req.query);
  if (filters.error) return res.status(400).json({ success: false, message: filters.error });
  const conditions = ["g.status = 'ACTIVE'", "t.status = 'ACTIVE'", "c.status = 'ACTIVE'", ...filters.conditions];
  const params = [...filters.params];
  const tenantId = id(req.query.tenant_id); if (req.query.tenant_id && !tenantId) return res.status(400).json({ success: false, message: 'Tenant tidak valid' }); if (tenantId) { conditions.push('g.tenant_id = ?'); params.push(tenantId); }
  const platform = text(req.query.platform); if (platform) { conditions.push('g.platform LIKE ?'); params.push(`%${platform}%`); }
  const minPrice = optionalNumber(req.query.min_price); if (minPrice !== null && minPrice < 0) return res.status(400).json({ success: false, message: 'Harga minimum tidak valid' }); if (minPrice !== null) { conditions.push('g.price >= ?'); params.push(minPrice); }
  const maxPrice = optionalNumber(req.query.max_price); if (maxPrice !== null && maxPrice < 0) return res.status(400).json({ success: false, message: 'Harga maksimum tidak valid' }); if (maxPrice !== null) { conditions.push('g.price <= ?'); params.push(maxPrice); }
  const where = ` WHERE ${conditions.join(' AND ')}`;
  const sort = SORTS[req.query.sort] || SORTS.newest;
  try {
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM games g INNER JOIN tenants t ON t.id = g.tenant_id INNER JOIN categories c ON c.id = g.category_id${where}`, params);
    const [rows] = await database.execute(`${gameSelect}${where} ORDER BY ${sort} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map(gameData), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { return errorResponse(error, res, 'Gagal mengambil katalog game'); }
}

async function getGame(req, res) {
  const gameId = id(req.params.id); if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' });
  try {
    const result = await validateOwnership(req, gameId);
    if (!result.game) return res.status(req.user.role === 'STORE_ADMIN' ? 404 : 404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' });
    return res.json({ success: true, data: gameData(result.game) });
  } catch (error) { return errorResponse(error, res, 'Gagal mengambil detail game'); }
}

async function getPublicGame(req, res) {
  const gameId = id(req.params.id); if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' });
  try { const game = await findGame(gameId, null, true); if (!game) return res.status(404).json({ success: false, message: 'Game tidak ditemukan' }); return res.json({ success: true, data: gameData(game) }); } catch (error) { return errorResponse(error, res, 'Gagal mengambil detail game'); }
}

async function createGame(req, res) {
  const tenantId = req.user.role === 'STORE_ADMIN' ? await resolvedTenantId(req) : id(req.body.tenant_id);
  if (!tenantId) return res.status(403).json({ success: false, message: 'Toko tidak valid' });
  try {
    const [tenantRows] = await database.execute("SELECT id FROM tenants WHERE id = ? AND status = 'ACTIVE' LIMIT 1", [tenantId]);
    if (!tenantRows.length) return res.status(400).json({ success: false, message: 'Toko tidak valid' });
    const payload = await validatePayload(req.body, true, tenantId); if (payload.error) return res.status(400).json({ success: false, message: payload.error });
    const [result] = await database.execute(`INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, release_date, price, discount, stock, image, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [tenantId, payload.categoryId, payload.name, payload.slug, payload.description, payload.developer, payload.publisher, payload.platform, payload.releaseDate, payload.price, payload.discount, payload.stock, payload.image, payload.status]);
    await createActivityLog(database, { userId: req.user.userId, action: 'CREATE_GAME', entityType: 'GAME', entityId: result.insertId, description: `Membuat game ${payload.name}` });
    return res.status(201).json({ success: true, message: 'Game berhasil dibuat', data: gameData(await findGame(result.insertId)) });
  } catch (error) { return errorResponse(error, res, 'Gagal membuat game'); }
}

async function updateGame(req, res) {
  const gameId = id(req.params.id); if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' });
  try {
    const result = await validateOwnership(req, gameId); if (!result.game) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' });
    const payload = await validatePayload(req.body, false, result.tenantId || result.game.tenant_id); if (payload.error) return res.status(400).json({ success: false, message: payload.error });
    const conditions = ['id = ?']; const params = [payload.categoryId, payload.name, payload.slug, payload.description, payload.developer, payload.publisher, payload.platform, payload.releaseDate, payload.price, payload.discount, payload.stock, payload.image, payload.status, gameId];
    if (result.tenantId) { conditions.push('tenant_id = ?'); params.push(result.tenantId); }
    const [updated] = await database.execute(`UPDATE games SET category_id = ?, name = ?, slug = ?, description = ?, developer = ?, publisher = ?, platform = ?, release_date = ?, price = ?, discount = ?, stock = ?, image = ?, status = ? WHERE ${conditions.join(' AND ')}`, params);
    if (!updated.affectedRows) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' });
    return res.json({ success: true, message: 'Game berhasil diperbarui', data: gameData(await findGame(gameId)) });
  } catch (error) { return errorResponse(error, res, 'Gagal memperbarui game'); }
}

async function updateStatus(req, res) {
  const gameId = id(req.params.id); const status = text(req.body.status); if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' }); if (!VALID_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Status game tidak valid' });
  try { const result = await validateOwnership(req, gameId); if (!result.game) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' }); const conditions = ['id = ?']; const params = [status, gameId]; if (result.tenantId) { conditions.push('tenant_id = ?'); params.push(result.tenantId); } const [updated] = await database.execute(`UPDATE games SET status = ? WHERE ${conditions.join(' AND ')}`, params); if (!updated.affectedRows) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' }); return res.json({ success: true, message: 'Status game berhasil diperbarui', data: gameData(await findGame(gameId)) }); } catch (error) { return errorResponse(error, res, 'Gagal mengubah status game'); }
}

async function deleteGame(req, res) {
  const gameId = id(req.params.id); if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' });
  try {
    const result = await validateOwnership(req, gameId); if (!result.game) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' });
    const [references] = await database.execute(`SELECT (SELECT COUNT(*) FROM order_items WHERE game_id = ?) AS order_count, (SELECT COUNT(*) FROM game_keys WHERE game_id = ?) AS key_count, (SELECT COUNT(*) FROM reviews WHERE game_id = ?) AS review_count, (SELECT COUNT(*) FROM cart_items WHERE game_id = ?) AS cart_count`, [gameId, gameId, gameId, gameId]);
    const hasReferences = Object.values(references[0]).some(value => Number(value) > 0);
    if (hasReferences) { await database.execute('UPDATE games SET status = \'INACTIVE\' WHERE id = ?', [gameId]); return res.json({ success: true, message: 'Game dinonaktifkan karena sudah memiliki data terkait.' }); }
    const conditions = ['id = ?']; const params = [gameId]; if (result.tenantId) { conditions.push('tenant_id = ?'); params.push(result.tenantId); } const [deleted] = await database.execute(`DELETE FROM games WHERE ${conditions.join(' AND ')}`, params); if (!deleted.affectedRows) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses' }); return res.json({ success: true, message: 'Game berhasil dihapus' });
  } catch (error) { return errorResponse(error, res, 'Gagal menghapus game'); }
}

module.exports = { listGames, listMyStoreGames, listPublicGames, getGame, getPublicGame, createGame, updateGame, updateStatus, deleteGame };
