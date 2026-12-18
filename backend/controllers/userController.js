const bcrypt = require('bcrypt');
const database = require('../config/database');
const { createActivityLog } = require('../services/notificationService');

const VALID_ROLES = ['SUPERADMIN', 'STORE_ADMIN', 'CUSTOMER'];
const VALID_STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const publicUserFields = `
  u.id, u.name, u.email, u.role, u.phone, u.profile_image, u.status,
  DATE_FORMAT(u.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
`;

function normalizeString(value) {
  return String(value ?? '').trim();
}

function normalizeEmail(value) {
  return normalizeString(value).toLowerCase();
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requestedLimit = Number.parseInt(query.limit, 10) || DEFAULT_LIMIT;
  const limit = Math.min(MAX_LIMIT, Math.max(1, requestedLimit));
  return { page, limit, offset: (page - 1) * limit };
}

function validateRole(role) {
  return VALID_ROLES.includes(role);
}

function validateStatus(status) {
  return VALID_STATUSES.includes(status);
}

function safeError(res, error, fallbackMessage) {
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'Email sudah digunakan' });
  }
  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
    return res.status(409).json({ success: false, message: 'Pengguna masih memiliki data terkait dan tidak dapat dihapus' });
  }
  console.error(fallbackMessage, error.message);
  return res.status(500).json({ success: false, message: fallbackMessage });
}

async function findUserById(connection, userId) {
  const [rows] = await connection.execute(
    `SELECT ${publicUserFields} FROM users u WHERE u.id = ? LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function findTenant(connection, tenantId) {
  const normalizedId = Number.parseInt(tenantId, 10);
  if (!Number.isInteger(normalizedId) || normalizedId <= 0) return null;
  const [rows] = await connection.execute(
    `SELECT id, store_name, store_slug, status
     FROM tenants WHERE id = ? LIMIT 1`,
    [normalizedId]
  );
  return rows[0] || null;
}

async function validateTenantForAdmin(connection, role, tenantId) {
  if (role !== 'STORE_ADMIN') return { tenantId: null };
  const tenant = await findTenant(connection, tenantId);
  if (!tenant || tenant.status !== 'ACTIVE') return { error: 'Toko tidak valid' };
  return { tenantId: tenant.id };
}

async function replaceTenantRelation(connection, userId, role, tenantId) {
  await connection.execute('DELETE FROM tenant_users WHERE user_id = ?', [userId]);
  if (role === 'STORE_ADMIN') {
    await connection.execute(
      'INSERT INTO tenant_users (tenant_id, user_id) VALUES (?, ?)',
      [tenantId, userId]
    );
  }
}

async function activeSuperadminCount(connection) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total FROM users
     WHERE role = 'SUPERADMIN' AND status = 'ACTIVE'`
  );
  return Number(rows[0]?.total || 0);
}

async function isUserReferencedByOrders(connection, userId) {
  const [rows] = await connection.execute(
    'SELECT COUNT(*) AS total FROM orders WHERE user_id = ?',
    [userId]
  );
  return Number(rows[0]?.total || 0) > 0;
}

async function listUsers(req, res) {
  const { page, limit, offset } = parsePagination(req.query);
  const search = normalizeString(req.query.search);
  const role = normalizeString(req.query.role);
  const status = normalizeString(req.query.status);

  if (role && !validateRole(role)) return res.status(400).json({ success: false, message: 'Role tidak valid' });
  if (status && !validateStatus(status)) return res.status(400).json({ success: false, message: 'Status tidak valid' });

  const conditions = [];
  const params = [];
  if (search) {
    conditions.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }
  if (role) { conditions.push('u.role = ?'); params.push(role); }
  if (status) { conditions.push('u.status = ?'); params.push(status); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM users u ${where}`, params);
    const [rows] = await database.execute(
      `SELECT ${publicUserFields},
              t.id AS tenant_id, t.store_name, t.status AS tenant_status
       FROM users u
       LEFT JOIN (
         SELECT user_id, MIN(tenant_id) AS tenant_id
         FROM tenant_users
         GROUP BY user_id
       ) tu ON tu.user_id = u.id
       LEFT JOIN tenants t ON t.id = tu.tenant_id
       ${where}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const data = rows.map(row => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      phone: row.phone,
      profile_image: row.profile_image,
      status: row.status,
      created_at: row.created_at,
      tenant: row.tenant_id ? { id: row.tenant_id, store_name: row.store_name, status: row.tenant_status } : null
    }));
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    return safeError(res, error, 'Gagal mengambil daftar pengguna');
  }
}

async function getUser(req, res) {
  try {
    const user = await findUserById(database, req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    const [tenants] = await database.execute(
      `SELECT t.id, t.store_name, t.store_slug, t.status
       FROM tenant_users tu
       INNER JOIN tenants t ON t.id = tu.tenant_id
       WHERE tu.user_id = ? ORDER BY t.store_name ASC`,
      [req.params.id]
    );
    return res.json({ success: true, data: { ...user, tenants } });
  } catch (error) {
    return safeError(res, error, 'Gagal mengambil detail pengguna');
  }
}

async function createUser(req, res) {
  const name = normalizeString(req.body.name);
  const email = normalizeEmail(req.body.email);
  const phone = normalizeString(req.body.phone) || null;
  const password = String(req.body.password || '');
  const role = normalizeString(req.body.role);

  if (!name) return res.status(400).json({ success: false, message: 'Nama wajib diisi' });
  if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ success: false, message: 'Email tidak valid' });
  if (password.length < 6) return res.status(400).json({ success: false, message: 'Password minimal 6 karakter' });
  if (!validateRole(role)) return res.status(400).json({ success: false, message: 'Role tidak valid' });

  const connection = await database.getConnection();
  try {
    const tenantResult = await validateTenantForAdmin(connection, role, req.body.tenant_id);
    if (tenantResult.error) return res.status(400).json({ success: false, message: tenantResult.error });

    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO users (name, email, password, phone, role, status)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE')`,
      [name, email, await bcrypt.hash(password, 10), phone, role]
    );
    if (role === 'STORE_ADMIN') {
      await connection.execute(
        'INSERT INTO tenant_users (tenant_id, user_id) VALUES (?, ?)',
        [tenantResult.tenantId, result.insertId]
      );
    }
    await connection.commit();
    await createActivityLog(database, { userId: req.user.userId, action: 'CREATE_USER', entityType: 'USER', entityId: result.insertId, description: `Membuat akun ${role}` });
    const user = await findUserById(connection, result.insertId);
    return res.status(201).json({ success: true, message: 'Pengguna berhasil dibuat', data: user });
  } catch (error) {
    await connection.rollback();
    return safeError(res, error, 'Gagal membuat pengguna');
  } finally {
    connection.release();
  }
}

async function updateUser(req, res) {
  const userId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(userId) || userId <= 0) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  const name = normalizeString(req.body.name);
  const email = normalizeEmail(req.body.email);
  const phone = normalizeString(req.body.phone) || null;
  const role = normalizeString(req.body.role);

  if (!name) return res.status(400).json({ success: false, message: 'Nama wajib diisi' });
  if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ success: false, message: 'Email tidak valid' });
  if (!validateRole(role)) return res.status(400).json({ success: false, message: 'Role tidak valid' });

  const connection = await database.getConnection();
  try {
    const existing = await findUserById(connection, userId);
    if (!existing) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    const tenantResult = await validateTenantForAdmin(connection, role, req.body.tenant_id);
    if (tenantResult.error) return res.status(400).json({ success: false, message: tenantResult.error });
    if (existing.role === 'SUPERADMIN' && existing.status === 'ACTIVE' && role !== 'SUPERADMIN' && await activeSuperadminCount(connection) <= 1) {
      return res.status(409).json({ success: false, message: 'Akun SUPERADMIN terakhir tidak dapat dinonaktifkan.' });
    }

    await connection.beginTransaction();
    await connection.execute(
      `UPDATE users SET name = ?, email = ?, phone = ?, role = ? WHERE id = ?`,
      [name, email, phone, role, userId]
    );
    await replaceTenantRelation(connection, userId, role, tenantResult.tenantId);
    await connection.commit();
    return res.json({ success: true, message: 'Data pengguna berhasil diperbarui', data: await findUserById(connection, userId) });
  } catch (error) {
    await connection.rollback();
    return safeError(res, error, 'Gagal memperbarui pengguna');
  } finally {
    connection.release();
  }
}

async function updatePassword(req, res) {
  const password = String(req.body.new_password || '');
  if (password.length < 6) return res.status(400).json({ success: false, message: 'Password minimal 6 karakter' });
  try {
    const [result] = await database.execute(
      'UPDATE users SET password = ? WHERE id = ?',
      [await bcrypt.hash(password, 10), req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    return res.json({ success: true, message: 'Password berhasil diubah' });
  } catch (error) {
    return safeError(res, error, 'Gagal mengubah password');
  }
}

async function updateStatus(req, res) {
  const status = normalizeString(req.body.status);
  if (!validateStatus(status)) return res.status(400).json({ success: false, message: 'Status tidak valid' });
  const connection = await database.getConnection();
  try {
    const user = await findUserById(connection, req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    if (user.role === 'SUPERADMIN' && user.status === 'ACTIVE' && status !== 'ACTIVE' && await activeSuperadminCount(connection) <= 1) {
      return res.status(409).json({ success: false, message: 'Akun SUPERADMIN terakhir tidak dapat dinonaktifkan.' });
    }
    await connection.execute('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
    return res.json({ success: true, message: 'Status pengguna berhasil diperbarui', data: await findUserById(connection, req.params.id) });
  } catch (error) {
    return safeError(res, error, 'Gagal mengubah status pengguna');
  } finally {
    connection.release();
  }
}

async function removeUser(req, res) {
  const connection = await database.getConnection();
  try {
    const user = await findUserById(connection, req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    if (user.role === 'SUPERADMIN' && user.status === 'ACTIVE' && await activeSuperadminCount(connection) <= 1) {
      return res.status(409).json({ success: false, message: 'Akun SUPERADMIN terakhir tidak dapat dinonaktifkan.' });
    }
    const hasOrders = await isUserReferencedByOrders(connection, req.params.id);
    if (hasOrders || user.role === 'SUPERADMIN') {
      await connection.execute("UPDATE users SET status = 'INACTIVE' WHERE id = ?", [req.params.id]);
      return res.json({ success: true, message: 'Pengguna berhasil dinonaktifkan' });
    }
    await connection.execute("UPDATE users SET status = 'INACTIVE' WHERE id = ?", [req.params.id]);
    return res.json({ success: true, message: 'Pengguna berhasil dinonaktifkan' });
  } catch (error) {
    return safeError(res, error, 'Gagal menonaktifkan pengguna');
  } finally {
    connection.release();
  }
}

module.exports = { listUsers, getUser, createUser, updateUser, updatePassword, updateStatus, removeUser };
