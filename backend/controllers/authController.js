const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const database = require('../config/database');
const { createActivityLog } = require('../services/notificationService');
const { registerSellerAccount } = require('../services/sellerService');

const SALT_ROUNDS = 10;

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function createToken(user, tenant) {
  const payload = {
    userId: user.id,
    role: user.role
  };

  if (tenant) {
    payload.tenantId = tenant.id;
    payload.tenantName = tenant.store_name;
  }

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function findUserWithTenant(userId) {
  const [rows] = await database.execute(
    `SELECT u.id, u.name, u.email, u.password, u.role, u.phone, u.status,
            t.id AS tenant_id, t.store_name, t.store_slug, t.status AS tenant_status
     FROM users u
     LEFT JOIN tenant_users tu ON tu.user_id = u.id
     LEFT JOIN tenants t ON t.id = tu.tenant_id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );

  if (!rows.length) {
    return null;
  }

  const row = rows[0];
  return {
    user: row,
    tenant: row.tenant_id
      ? {
          id: row.tenant_id,
          store_name: row.store_name,
          store_slug: row.store_slug,
          status: row.tenant_status
        }
      : null
  };
}

async function register(req, res) {
  const { name, email, password, phone } = req.body;

  if (!name || !String(name).trim()) {
    return res.status(400).json({ success: false, message: 'Nama wajib diisi' });
  }

  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
    return res.status(400).json({ success: false, message: 'Email tidak valid' });
  }

  if (!password || String(password).length < 6) {
    return res.status(400).json({
      success: false,
      message: 'Password minimal 6 karakter'
    });
  }

  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS);

  try {
    await database.execute(
      `INSERT INTO users (name, email, password, role, phone)
       VALUES (?, ?, ?, 'CUSTOMER', ?)`,
      [String(name).trim(), normalizedEmail, passwordHash, phone || null]
    );

    return res.status(201).json({
      success: true,
      message: 'Registrasi berhasil'
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar'
      });
    }

    console.error('Register error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Registrasi gagal'
    });
  }
}

async function login(req, res) {
  const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!normalizedEmail || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email dan password wajib diisi'
    });
  }

  try {
    const [rows] = await database.execute(
      `SELECT id, name, email, password, role, status
       FROM users WHERE email = ? LIMIT 1`,
      [normalizedEmail]
    );

    if (!rows.length) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah'
      });
    }

    const user = rows[0];
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'Akun tidak aktif'
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah'
      });
    }

    const result = await findUserWithTenant(user.id);
    await createActivityLog(database, { userId: user.id, action: 'LOGIN', entityType: 'USER', entityId: user.id, description: `Login berhasil untuk ${user.email}` });
    const token = createToken(user, result.tenant);
    const responseUser = publicUser(user);

    if (result.tenant) {
      responseUser.tenant = result.tenant;
    }

    return res.json({
      success: true,
      message: 'Login berhasil',
      token,
      user: responseUser
    });
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Login gagal'
    });
  }
}

async function getCurrentUser(req, res) {
  try {
    const result = await findUserWithTenant(req.user.userId);

    if (!result || result.user.status !== 'ACTIVE') {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan'
      });
    }

    const user = publicUser(result.user);
    if (result.tenant) {
      user.tenant = result.tenant;
    }

    return res.json({ success: true, user });
  } catch (error) {
    console.error('Get current user error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data user'
    });
  }
}

async function registerSeller(req, res) {
  const result = await registerSellerAccount(req.body || {});
  return res.status(result.status).json(result.payload);
}

module.exports = {
  register,
  registerSeller,
  login,
  getCurrentUser
};