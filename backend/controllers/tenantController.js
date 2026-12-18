const bcrypt = require('bcrypt');

const database = require('../config/database');
const Tenant = require('../models/Tenant');

const VALID_STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeTenantBody(body, includeSlug = true) {
  const data = {
    store_name: String(body.store_name || '').trim(),
    store_slug: String(body.store_slug || '').trim().toLowerCase(),
    description: String(body.description || '').trim() || null,
    logo: String(body.logo || '').trim() || null,
    phone: String(body.phone || '').trim() || null,
    email: String(body.email || '').trim().toLowerCase() || null,
    address: String(body.address || '').trim() || null,
    bank_name: String(body.bank_name || '').trim() || null,
    bank_account: String(body.bank_account || '').trim() || null,
    bank_account_name: String(body.bank_account_name || '').trim() || null,
    ewallet_name: String(body.ewallet_name || '').trim() || null,
    ewallet_account: String(body.ewallet_account || '').trim() || null,
    qris_image: String(body.qris_image || '').trim() || null
  };

  if (!includeSlug) {
    delete data.store_slug;
  }

  return data;
}

function validateTenant(data, requireSlug = true) {
  if (!data.store_name) return 'Nama toko wajib diisi';
  if (requireSlug && !data.store_slug) return 'Slug toko wajib diisi';
  if (data.email && !EMAIL_PATTERN.test(data.email)) return 'Email toko tidak valid';
  return null;
}

function handleDatabaseError(error, res, fallbackMessage) {
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'Slug atau data unik sudah digunakan' });
  }
  console.error(fallbackMessage, error.message);
  return res.status(500).json({ success: false, message: fallbackMessage });
}

async function listTenants(req, res) {
  try {
    return res.json({ success: true, data: await Tenant.findAll() });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil daftar toko');
  }
}

async function getTenant(req, res) {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return res.status(404).json({ success: false, message: 'Toko tidak ditemukan' });
    return res.json({ success: true, data: tenant });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil detail toko');
  }
}

async function createTenant(req, res) {
  const data = normalizeTenantBody(req.body);
  const validationError = validateTenant(data);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  try {
    if (await Tenant.findBySlug(data.store_slug)) {
      return res.status(409).json({ success: false, message: 'Slug toko sudah digunakan' });
    }
    return res.status(201).json({ success: true, message: 'Toko berhasil dibuat', data: await Tenant.create(data) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal membuat toko');
  }
}

async function updateTenant(req, res) {
  const data = normalizeTenantBody(req.body);
  const validationError = validateTenant(data);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return res.status(404).json({ success: false, message: 'Toko tidak ditemukan' });
    const slugOwner = await Tenant.findBySlug(data.store_slug);
    if (slugOwner && slugOwner.id !== Number(req.params.id)) {
      return res.status(409).json({ success: false, message: 'Slug toko sudah digunakan' });
    }
    return res.json({ success: true, message: 'Toko berhasil diperbarui', data: await Tenant.update(req.params.id, data) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal memperbarui toko');
  }
}

async function updateTenantStatus(req, res) {
  const { status } = req.body;
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, message: 'Status toko tidak valid' });
  }

  try {
    if (!await Tenant.findById(req.params.id)) return res.status(404).json({ success: false, message: 'Toko tidak ditemukan' });
    return res.json({ success: true, message: 'Status toko berhasil diperbarui', data: await Tenant.updateStatus(req.params.id, status) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal memperbarui status toko');
  }
}

async function removeTenant(req, res) {
  try {
    if (!await Tenant.findById(req.params.id)) return res.status(404).json({ success: false, message: 'Toko tidak ditemukan' });
    const related = await Tenant.countRelatedData(req.params.id);
    if (related.games_count > 0 || related.admins_count > 0 || related.transactions_count > 0) {
      return res.status(409).json({ success: false, message: 'Toko tidak dapat dihapus karena masih memiliki data terkait' });
    }
    await Tenant.delete(req.params.id);
    return res.json({ success: true, message: 'Toko berhasil dihapus' });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal menghapus toko');
  }
}

async function getMyStore(req, res) {
  try {
    return res.json({ success: true, data: req.tenantDetails });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil toko milik user');
  }
}

async function updateMyStore(req, res) {
  const data = normalizeTenantBody(req.body, false);
  const validationError = validateTenant(data, false);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  try {
    const current = req.tenantDetails;
    const updated = await Tenant.update(req.tenantId, { ...data, store_slug: current.store_slug });
    return res.json({ success: true, message: 'Informasi toko berhasil diperbarui', data: updated });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal memperbarui informasi toko');
  }
}

async function listPublicTenants(req, res) {
  try {
    return res.json({ success: true, data: await Tenant.findActive() });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil toko aktif');
  }
}

async function createTenantAdmin(req, res) {
  const { name, email, password, phone } = req.body;
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (!await Tenant.findById(req.params.tenantId)) return res.status(404).json({ success: false, message: 'Toko tidak ditemukan' });
  if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: 'Nama admin wajib diisi' });
  if (!EMAIL_PATTERN.test(normalizedEmail)) return res.status(400).json({ success: false, message: 'Email admin tidak valid' });
  if (!password || String(password).length < 6) return res.status(400).json({ success: false, message: 'Password minimal 6 karakter' });

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const [userResult] = await connection.execute(
      `INSERT INTO users (name, email, password, role, phone)
       VALUES (?, ?, ?, 'STORE_ADMIN', ?)`,
      [String(name).trim(), normalizedEmail, await bcrypt.hash(String(password), 10), phone || null]
    );
    await connection.execute(
      'INSERT INTO tenant_users (tenant_id, user_id) VALUES (?, ?)',
      [req.params.tenantId, userResult.insertId]
    );
    await connection.commit();
    return res.status(201).json({ success: true, message: 'Admin toko berhasil dibuat', data: { id: userResult.insertId, name: String(name).trim(), email: normalizedEmail, role: 'STORE_ADMIN', status: 'ACTIVE' } });
  } catch (error) {
    await connection.rollback();
    return handleDatabaseError(error, res, error.code === 'ER_DUP_ENTRY' ? 'Email atau hubungan admin sudah digunakan' : 'Gagal membuat admin toko');
  } finally {
    connection.release();
  }
}

async function listTenantAdmins(req, res) {
  try {
    if (!await Tenant.findById(req.params.tenantId)) return res.status(404).json({ success: false, message: 'Toko tidak ditemukan' });
    return res.json({ success: true, data: await Tenant.findAdmins(req.params.tenantId) });
  } catch (error) {
    return handleDatabaseError(error, res, 'Gagal mengambil admin toko');
  }
}

module.exports = {
  listTenants,
  getTenant,
  createTenant,
  updateTenant,
  updateTenantStatus,
  removeTenant,
  getMyStore,
  updateMyStore,
  listPublicTenants,
  createTenantAdmin,
  listTenantAdmins
};