const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const database = require('../config/database');
const { generateSlug } = require('../utils/slug');
const { createActivityLog } = require('./notificationService');

const SALT_ROUNDS = 10;

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function signUserToken(user, tenant) {
  const payload = {
    userId: Number(user.id),
    role: user.role
  };
  if (tenant) {
    payload.tenantId = Number(tenant.id);
    payload.tenantName = tenant.store_name;
  }
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });
}

async function resolveUniqueStoreSlug(connection, storeName) {
  const base = generateSlug(storeName) || `toko-${Date.now()}`;
  const [existing] = await connection.execute('SELECT id FROM tenants WHERE store_slug = ? LIMIT 1', [base]);
  if (!existing.length) return base;
  return `${base}-${Date.now().toString().slice(-5)}`;
}

function validateStoreFields(body = {}) {
  const storeName = String(body.store_name || '').trim();
  const description = String(body.description || '').trim() || `Toko game digital dan top up resmi ${storeName}.`;
  const phone = String(body.store_phone || body.phone || '').trim() || null;
  const email = String(body.store_email || '').trim().toLowerCase() || null;
  const address = String(body.address || '').trim() || null;

  if (!storeName || storeName.length < 3 || storeName.length > 150) {
    return { error: 'Nama toko wajib diisi (3-150 karakter).' };
  }
  if (email && !isValidEmail(email)) {
    return { error: 'Email toko tidak valid.' };
  }
  return { storeName, description, phone, email, address };
}

async function openStoreForCustomer(userId, body = {}) {
  const parsed = validateStoreFields(body);
  if (parsed.error) return { status: 400, payload: { success: false, message: parsed.error } };

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();

    const [userRows] = await connection.execute(
      'SELECT id, name, email, role, phone, status FROM users WHERE id = ? LIMIT 1 FOR UPDATE',
      [userId]
    );
    const user = userRows[0];
    if (!user || user.status !== 'ACTIVE') {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: 'User tidak ditemukan atau tidak aktif.' } };
    }
    if (user.role !== 'CUSTOMER') {
      await connection.rollback();
      return { status: 403, payload: { success: false, message: 'Hanya akun pembeli (Customer) yang dapat membuka toko baru.' } };
    }

    const [existingLink] = await connection.execute('SELECT tenant_id FROM tenant_users WHERE user_id = ? LIMIT 1', [userId]);
    if (existingLink.length) {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Akun ini sudah terhubung dengan sebuah toko.' } };
    }

    const storeSlug = await resolveUniqueStoreSlug(connection, parsed.storeName);
    const [tenantResult] = await connection.execute(
      `INSERT INTO tenants (store_name, store_slug, description, phone, email, address, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [parsed.storeName, storeSlug, parsed.description, parsed.phone || user.phone, parsed.email || user.email, parsed.address]
    );
    const tenantId = Number(tenantResult.insertId);

    await connection.execute('INSERT INTO tenant_users (tenant_id, user_id) VALUES (?, ?)', [tenantId, userId]);
    await connection.execute("UPDATE users SET role = 'STORE_ADMIN', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [userId]);

    await createActivityLog(connection, {
      userId,
      action: 'OPEN_STORE',
      entityType: 'TENANT',
      entityId: tenantId,
      description: `Customer ${user.email} membuka toko ${parsed.storeName}`
    });

    await connection.commit();

    const updatedUser = {
      id: Number(user.id),
      name: user.name,
      email: user.email,
      role: 'STORE_ADMIN',
      tenant: {
        id: tenantId,
        store_name: parsed.storeName,
        store_slug: storeSlug,
        status: 'ACTIVE'
      }
    };
    const token = signUserToken(updatedUser, updatedUser.tenant);

    return {
      status: 201,
      payload: {
        success: true,
        message: 'Selamat! Toko Anda berhasil dibuka. Mengarahkan ke Dashboard Toko...',
        token,
        user: updatedUser
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Open store error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal membuka toko baru.' } };
  } finally {
    connection.release();
  }
}

async function registerSellerAccount(body = {}) {
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const userPhone = String(body.phone || '').trim() || null;

  if (!name) return { status: 400, payload: { success: false, message: 'Nama lengkap wajib diisi.' } };
  if (!email || !isValidEmail(email)) return { status: 400, payload: { success: false, message: 'Email tidak valid.' } };
  if (!password || password.length < 6) return { status: 400, payload: { success: false, message: 'Password minimal 6 karakter.' } };

  const parsedStore = validateStoreFields(body);
  if (parsedStore.error) return { status: 400, payload: { success: false, message: parsedStore.error } };

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const connection = await database.getConnection();

  try {
    await connection.beginTransaction();

    const [dupUser] = await connection.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (dupUser.length) {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Email sudah terdaftar. Silakan login terlebih dahulu lalu buka toko.' } };
    }

    const [userRes] = await connection.execute(
      `INSERT INTO users (name, email, password, role, phone, status)
       VALUES (?, ?, ?, 'STORE_ADMIN', ?, 'ACTIVE')`,
      [name, email, passwordHash, userPhone]
    );
    const userId = Number(userRes.insertId);

    const storeSlug = await resolveUniqueStoreSlug(connection, parsedStore.storeName);
    const [tenantRes] = await connection.execute(
      `INSERT INTO tenants (store_name, store_slug, description, phone, email, address, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [parsedStore.storeName, storeSlug, parsedStore.description, parsedStore.phone || userPhone, parsedStore.email || email, parsedStore.address]
    );
    const tenantId = Number(tenantRes.insertId);

    await connection.execute('INSERT INTO tenant_users (tenant_id, user_id) VALUES (?, ?)', [tenantId, userId]);
    await createActivityLog(connection, {
      userId,
      action: 'REGISTER_SELLER',
      entityType: 'TENANT',
      entityId: tenantId,
      description: `Pendaftaran penjual baru ${email} (${parsedStore.storeName})`
    });

    await connection.commit();

    const user = {
      id: userId,
      name,
      email,
      role: 'STORE_ADMIN',
      tenant: {
        id: tenantId,
        store_name: parsedStore.storeName,
        store_slug: storeSlug,
        status: 'ACTIVE'
      }
    };
    const token = signUserToken(user, user.tenant);

    return {
      status: 201,
      payload: {
        success: true,
        message: 'Pendaftaran penjual berhasil! Selamat datang di Dashboard Toko.',
        token,
        user
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Register seller error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal mendaftarkan akun penjual.' } };
  } finally {
    connection.release();
  }
}

module.exports = {
  openStoreForCustomer,
  registerSellerAccount
};
