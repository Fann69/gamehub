const database = require('../config/database');

const tenantFields = `
  id, store_name, store_slug, description, logo, phone, email, address,
  bank_name, bank_account, bank_account_name, ewallet_name, ewallet_account, qris_image,
  status, created_at, updated_at
`;

async function findAll() {
  const [rows] = await database.execute(
    `SELECT ${tenantFields} FROM tenants ORDER BY created_at DESC`
  );
  return rows;
}

async function findActive() {
  const [rows] = await database.execute(
    `SELECT id, store_name, store_slug, description, logo
     FROM tenants WHERE status = 'ACTIVE' ORDER BY store_name ASC`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await database.execute(
    `SELECT ${tenantFields} FROM tenants WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function findBySlug(storeSlug) {
  const [rows] = await database.execute(
    'SELECT id FROM tenants WHERE store_slug = ? LIMIT 1',
    [storeSlug]
  );
  return rows[0] || null;
}

async function create(data) {
  const [result] = await database.execute(
    `INSERT INTO tenants
      (store_name, store_slug, description, logo, phone, email, address, bank_name, bank_account, bank_account_name, ewallet_name, ewallet_account, qris_image, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    [data.store_name, data.store_slug, data.description, data.logo,
      data.phone, data.email, data.address, data.bank_name, data.bank_account,
      data.bank_account_name, data.ewallet_name, data.ewallet_account, data.qris_image]
  );
  return findById(result.insertId);
}

async function update(id, data) {
  const [result] = await database.execute(
    `UPDATE tenants SET
      store_name = ?, store_slug = ?, description = ?, logo = ?,
      phone = ?, email = ?, address = ?, bank_name = ?, bank_account = ?,
      bank_account_name = ?, ewallet_name = ?, ewallet_account = ?, qris_image = ?
     WHERE id = ?`,
    [data.store_name, data.store_slug, data.description, data.logo,
      data.phone, data.email, data.address, data.bank_name, data.bank_account,
      data.bank_account_name, data.ewallet_name, data.ewallet_account, data.qris_image, id]
  );
  return result.affectedRows ? findById(id) : null;
}

async function updateStatus(id, status) {
  const [result] = await database.execute(
    'UPDATE tenants SET status = ? WHERE id = ?',
    [status, id]
  );
  return result.affectedRows ? findById(id) : null;
}

async function deleteTenant(id) {
  const [result] = await database.execute('DELETE FROM tenants WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

async function findByUserId(userId) {
  const [rows] = await database.execute(
    `SELECT t.id, t.store_name, t.store_slug, t.description, t.logo, t.phone,
            t.email, t.address, t.status, t.created_at, t.updated_at
     FROM tenants t
     INNER JOIN tenant_users tu ON tu.tenant_id = t.id
     WHERE tu.user_id = ?
     ORDER BY t.id
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function getTenantIdByUserId(userId) {
  const [rows] = await database.execute(
    `SELECT tu.tenant_id
     FROM tenant_users tu
     INNER JOIN users u ON u.id = tu.user_id
     WHERE tu.user_id = ? AND u.role = 'STORE_ADMIN'
     ORDER BY tu.tenant_id
     LIMIT 1`,
    [userId]
  );
  return rows[0]?.tenant_id || null;
}

async function countRelatedData(tenantId) {
  const [rows] = await database.execute(
    `SELECT
       (SELECT COUNT(*) FROM games WHERE tenant_id = ?) AS games_count,
       (SELECT COUNT(*) FROM tenant_users WHERE tenant_id = ?) AS admins_count,
       (SELECT COUNT(*) FROM order_items WHERE tenant_id = ?) AS transactions_count`,
    [tenantId, tenantId, tenantId]
  );
  return rows[0];
}

async function findAdmins(tenantId) {
  const [rows] = await database.execute(
    `SELECT u.id, u.name, u.email, u.role, u.status, u.phone, u.created_at
     FROM users u
     INNER JOIN tenant_users tu ON tu.user_id = u.id
     WHERE tu.tenant_id = ? AND u.role = 'STORE_ADMIN'
     ORDER BY u.created_at ASC`,
    [tenantId]
  );
  return rows;
}

module.exports = {
  findAll,
  findActive,
  findById,
  findBySlug,
  create,
  update,
  updateStatus,
  delete: deleteTenant,
  findByUserId,
  getTenantIdByUserId,
  countRelatedData,
  findAdmins
};