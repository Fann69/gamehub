const database = require('../config/database');
const Tenant = require('../models/Tenant');

const VALID_STATUSES = ['AVAILABLE', 'RESERVED', 'SOLD'];
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function text(value) { return String(value ?? '').trim(); }
function id(value) { const parsed = Number.parseInt(value, 10); return Number.isInteger(parsed) && parsed > 0 ? parsed : null; }
function pagination(query) { const page = Math.max(1, Number.parseInt(query.page, 10) || 1); const limit = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_LIMIT)); return { page, limit, offset: (page - 1) * limit }; }
function maskLicenseKey(key) { const value = String(key || ''); if (value.length <= 8) return '****'; const suffix = value.slice(-4).replace(/^-+/, ''); return `${value.slice(0, 4)}-****-****-${suffix}`; }
function normalizeKey(value) { return text(value); }
function safeError(error, res, fallback) { if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'License key sudah terdaftar.' }); console.error(fallback, error.message); return res.status(500).json({ success: false, message: fallback }); }

const keySelect = `
  SELECT gk.id, gk.game_id, g.name AS game_name, g.tenant_id, t.store_name,
         gk.license_key, gk.status,
         DATE_FORMAT(gk.sold_at, '%Y-%m-%d %H:%i:%s') AS sold_at,
         DATE_FORMAT(gk.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
  FROM game_keys gk
  INNER JOIN games g ON g.id = gk.game_id
  INNER JOIN tenants t ON t.id = g.tenant_id`;

function publicKey(row) {
  return {
    id: Number(row.id), game_id: Number(row.game_id), game_name: row.game_name,
    tenant_id: Number(row.tenant_id), store_name: row.store_name,
    license_key_masked: maskLicenseKey(row.license_key), status: row.status,
    sold_at: row.sold_at, created_at: row.created_at
  };
}

async function resolveTenant(req) { return req.user.role === 'STORE_ADMIN' ? Tenant.getTenantIdByUserId(req.user.userId) : null; }
async function findGameForAccess(connection, gameId, tenantId = null) { const params = [gameId]; const ownership = tenantId ? ' AND g.tenant_id = ?' : ''; if (tenantId) params.push(tenantId); const [rows] = await connection.execute(`SELECT g.id, g.tenant_id, g.status, t.store_name FROM games g INNER JOIN tenants t ON t.id = g.tenant_id WHERE g.id = ?${ownership} LIMIT 1`, params); return rows[0] || null; }
async function findKey(connection, keyId, tenantId = null) { const params = [keyId]; const ownership = tenantId ? ' AND g.tenant_id = ?' : ''; if (tenantId) params.push(tenantId); const [rows] = await connection.execute(`${keySelect} WHERE gk.id = ?${ownership} LIMIT 1`, params); return rows[0] || null; }
async function syncGameStock(connection, gameId) { await connection.execute("UPDATE games SET stock = (SELECT COUNT(*) FROM game_keys WHERE game_id = ? AND status = 'AVAILABLE') WHERE id = ?", [gameId, gameId]); }

function filterQuery(req, tenantId) {
  const conditions = [];
  const params = [];
  if (tenantId) { conditions.push('g.tenant_id = ?'); params.push(tenantId); }
  const gameId = id(req.query.game_id); if (req.query.game_id && !gameId) return { error: 'Game tidak valid' }; if (gameId) { conditions.push('gk.game_id = ?'); params.push(gameId); }
  const requestedTenant = id(req.query.tenant_id); if (req.query.tenant_id && !requestedTenant) return { error: 'Tenant tidak valid' }; if (!tenantId && requestedTenant) { conditions.push('g.tenant_id = ?'); params.push(requestedTenant); }
  const status = text(req.query.status); if (status && !VALID_STATUSES.includes(status)) return { error: 'Status game key tidak valid' }; if (status) { conditions.push('gk.status = ?'); params.push(status); }
  const search = text(req.query.search); if (search) { const pattern = `%${search}%`; conditions.push('(g.name LIKE ? OR t.store_name LIKE ? OR gk.license_key LIKE ?)'); params.push(pattern, pattern, pattern); }
  return { conditions, params };
}

async function listKeys(req, res) {
  const { page, limit, offset } = pagination(req.query);
  const tenantId = await resolveTenant(req);
  if (req.user.role === 'STORE_ADMIN' && !tenantId) return res.status(403).json({ success: false, message: 'Akun admin belum terhubung dengan toko' });
  const filters = filterQuery(req, tenantId); if (filters.error) return res.status(400).json({ success: false, message: filters.error });
  const where = filters.conditions.length ? ` WHERE ${filters.conditions.join(' AND ')}` : '';
  try {
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM game_keys gk INNER JOIN games g ON g.id = gk.game_id INNER JOIN tenants t ON t.id = g.tenant_id${where}`, filters.params);
    const [rows] = await database.execute(`${keySelect}${where} ORDER BY gk.created_at DESC LIMIT ? OFFSET ?`, [...filters.params, limit, offset]);
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map(publicKey), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { return safeError(error, res, 'Gagal mengambil daftar game key'); }
}

async function listMyStoreKeys(req, res) { return listKeys(req, res); }

async function getKey(req, res) {
  const keyId = id(req.params.id); if (!keyId) return res.status(400).json({ success: false, message: 'ID game key tidak valid' });
  const tenantId = await resolveTenant(req);
  try { const key = await findKey(database, keyId, tenantId); if (!key) return res.status(404).json({ success: false, message: 'Game key tidak ditemukan atau Anda tidak memiliki akses.' }); return res.json({ success: true, data: publicKey(key) }); } catch (error) { return safeError(error, res, 'Gagal mengambil detail game key'); }
}

async function revealKey(req, res) {
  const keyId = id(req.params.id); if (!keyId) return res.status(400).json({ success: false, message: 'ID game key tidak valid' });
  const tenantId = await resolveTenant(req);
  try { const key = await findKey(database, keyId, tenantId); if (!key) return res.status(404).json({ success: false, message: 'Game key tidak ditemukan atau Anda tidak memiliki akses.' }); return res.json({ success: true, license_key: key.license_key }); } catch (error) { return safeError(error, res, 'Gagal membuka game key'); }
}

async function createKey(req, res) {
  const gameId = id(req.body.game_id); const licenseKey = normalizeKey(req.body.license_key); const tenantId = await resolveTenant(req);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid' });
  if (!licenseKey || licenseKey.length > 255) return res.status(400).json({ success: false, message: 'License key wajib diisi dan maksimal 255 karakter' });
  try {
    const game = await findGameForAccess(database, gameId, tenantId);
    if (!game) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses.' });
    if (game.status === 'INACTIVE') return res.status(400).json({ success: false, message: 'Game tidak aktif.' });
    const [result] = await database.execute('INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, \'AVAILABLE\')', [gameId, licenseKey]);
    await syncGameStock(database, gameId);
    return res.status(201).json({ success: true, message: 'Game key berhasil ditambahkan.', data: publicKey(await findKey(database, result.insertId, tenantId)) });
  } catch (error) { return safeError(error, res, 'Gagal menambahkan game key'); }
}

async function bulkCreateKeys(req, res) {
  const gameId = id(req.body.game_id); const input = Array.isArray(req.body.license_keys) ? req.body.license_keys.map(normalizeKey).filter(Boolean) : []; const tenantId = await resolveTenant(req);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid' });
  const uniqueKeys = [...new Set(input)]; const invalid = uniqueKeys.filter(key => key.length > 255); if (!uniqueKeys.length) return res.status(400).json({ success: false, message: 'License key wajib diisi' });
  const connection = await database.getConnection();
  try {
    const game = await findGameForAccess(connection, gameId, tenantId); if (!game) return res.status(404).json({ success: false, message: 'Game tidak ditemukan atau Anda tidak memiliki akses.' }); if (game.status === 'INACTIVE') return res.status(400).json({ success: false, message: 'Game tidak aktif.' });
    const validKeys = uniqueKeys.filter(key => key.length <= 255); const duplicateInput = input.length - uniqueKeys.length; const placeholders = validKeys.map(() => '?').join(','); let existing = [];
    if (validKeys.length) { const [rows] = await connection.execute(`SELECT license_key FROM game_keys WHERE license_key IN (${placeholders})`, validKeys); existing = rows.map(row => row.license_key); }
    const existingSet = new Set(existing); const toInsert = validKeys.filter(key => !existingSet.has(key));
    await connection.beginTransaction();
    if (toInsert.length) { await connection.execute(`INSERT INTO game_keys (game_id, license_key, status) VALUES ${toInsert.map(() => '(?, ?, \'AVAILABLE\')').join(',')}`, toInsert.flatMap(key => [gameId, key])); await syncGameStock(connection, gameId); }
    await connection.commit();
    return res.status(201).json({ success: true, message: 'Game key berhasil diproses', data: { inserted: toInsert.length, duplicates: duplicateInput + existing.length, invalid: invalid.length } });
  } catch (error) { await connection.rollback(); return safeError(error, res, 'Gagal memproses game key'); } finally { connection.release(); }
}

async function deleteKey(req, res) {
  const keyId = id(req.params.id); const tenantId = await resolveTenant(req); if (!keyId) return res.status(400).json({ success: false, message: 'ID game key tidak valid' });
  try { const key = await findKey(database, keyId, tenantId); if (!key) return res.status(404).json({ success: false, message: 'Game key tidak ditemukan atau Anda tidak memiliki akses.' }); if (key.status === 'SOLD') return res.status(409).json({ success: false, message: 'Game key yang sudah terjual tidak dapat dihapus.' }); if (key.status === 'RESERVED') return res.status(409).json({ success: false, message: 'Game key sedang digunakan.' }); await database.execute('DELETE FROM game_keys WHERE id = ? AND status = \'AVAILABLE\'', [keyId]); await syncGameStock(database, key.game_id); return res.json({ success: true, message: 'Game key berhasil dihapus.' }); } catch (error) { return safeError(error, res, 'Gagal menghapus game key'); }
}

async function getStats(req, res) {
  const tenantId = await resolveTenant(req); if (req.user.role === 'STORE_ADMIN' && !tenantId) return res.status(403).json({ success: false, message: 'Akun admin belum terhubung dengan toko' });
  const ownership = tenantId ? ' AND g.tenant_id = ?' : ''; const params = tenantId ? [tenantId] : [];
  try { const [rows] = await database.execute(`SELECT COUNT(*) AS total_keys, SUM(gk.status = 'AVAILABLE') AS available_keys, SUM(gk.status = 'RESERVED') AS reserved_keys, SUM(gk.status = 'SOLD') AS sold_keys FROM game_keys gk INNER JOIN games g ON g.id = gk.game_id WHERE 1 = 1${ownership}`, params); const row = rows[0] || {}; return res.json({ success: true, data: { total_keys: Number(row.total_keys || 0), available_keys: Number(row.available_keys || 0), reserved_keys: Number(row.reserved_keys || 0), sold_keys: Number(row.sold_keys || 0) } }); } catch (error) { return safeError(error, res, 'Gagal mengambil statistik game key'); }
}

async function reserveAvailableKey(connection, gameId, tenantId) {
  const game = await findGameForAccess(connection, gameId, tenantId); if (!game) return null;
  const [rows] = await connection.execute("SELECT id, license_key FROM game_keys WHERE game_id = ? AND status = 'AVAILABLE' ORDER BY id LIMIT 1 FOR UPDATE", [gameId]); if (!rows.length) return null;
  const [updated] = await connection.execute("UPDATE game_keys SET status = 'RESERVED' WHERE id = ? AND status = 'AVAILABLE'", [rows[0].id]); if (!updated.affectedRows) return null; await syncGameStock(connection, gameId); return rows[0].id;
}

module.exports = { listKeys, listMyStoreKeys, getKey, revealKey, createKey, bulkCreateKeys, deleteKey, getStats, reserveAvailableKey, maskLicenseKey };
