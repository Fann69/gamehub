const database = require('../config/database');
const { openStoreForCustomer } = require('../services/sellerService');
const {
  listCustomerEwallets,
  linkCustomerEwallet,
  unlinkCustomerEwallet
} = require('../services/ewalletService');

function formatMoney(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function safeText(value) {
  return value == null ? '-' : String(value);
}

function normalizeUserForProfile(row) {
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone || null,
    role: row.role,
    status: row.status,
    profile_image: row.profile_image || null,
    created_at: row.created_at,
    updated_at: row.updated_at || null
  };
}

async function getDashboardSummary(req, res) {
  const userId = Number(req.user.userId);

  if (!userId) {
    return res.status(401).json({ success: false, message: 'User tidak valid' });
  }

  try {
    const [summaryRows] = await database.execute(
      `SELECT
        (SELECT COUNT(*) FROM orders WHERE user_id = ?) AS total_orders,
        (SELECT COUNT(*) FROM orders WHERE user_id = ? AND status = 'COMPLETED') AS completed_orders,
        (SELECT COUNT(*) FROM orders WHERE user_id = ? AND status IN ('PENDING', 'PROCESSING')) AS pending_orders,
        (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE user_id = ? AND payment_status = 'PAID') AS total_spent,
        (SELECT COUNT(DISTINCT oi.game_id)
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         INNER JOIN game_keys gk ON gk.id = oi.game_key_id
         WHERE o.user_id = ?
           AND o.payment_status = 'PAID'
           AND gk.status = 'SOLD') AS owned_games,
        (SELECT COUNT(*)
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         INNER JOIN game_keys gk ON gk.id = oi.game_key_id
         WHERE o.user_id = ?
           AND o.payment_status = 'PAID'
           AND gk.status = 'SOLD') AS owned_game_keys`,
      [userId, userId, userId, userId, userId, userId]
    );

    const row = summaryRows[0] || {};

    return res.json({
      success: true,
      data: {
        total_orders: Number(row.total_orders || 0),
        completed_orders: Number(row.completed_orders || 0),
        pending_orders: Number(row.pending_orders || 0),
        total_spent: formatMoney(row.total_spent),
        owned_games: Number(row.owned_games || 0),
        owned_game_keys: Number(row.owned_game_keys || 0)
      }
    });
  } catch (error) {
    console.error('Customer dashboard summary error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat ringkasan dashboard customer' });
  }
}

async function getProfile(req, res) {
  const userId = Number(req.user.userId);

  try {
    const [rows] = await database.execute(
      `SELECT id, name, email, phone, role, status, profile_image,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [userId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Profil tidak ditemukan' });
    }

    return res.json({ success: true, data: normalizeUserForProfile(rows[0]) });
  } catch (error) {
    console.error('Get customer profile error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat profil customer' });
  }
}

async function updateProfile(req, res) {
  const userId = Number(req.user.userId);
  const { name, phone, profile_image } = req.body || {};
  const safeName = String(name || '').trim();
  const safePhone = String(phone || '').trim() || null;

  if (!safeName) {
    return res.status(400).json({ success: false, message: 'Nama tidak boleh kosong' });
  }

  try {
    await database.execute(
      `UPDATE users
       SET name = ?, phone = ?, profile_image = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [safeName, safePhone, profile_image || null, userId]
    );

    const [rows] = await database.execute(
      `SELECT id, name, email, phone, role, status, profile_image,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
       FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );

    return res.json({ success: true, message: 'Profil berhasil diperbarui', data: normalizeUserForProfile(rows[0]) });
  } catch (error) {
    console.error('Update customer profile error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui profil customer' });
  }
}

async function getLibrary(req, res) {
  const userId = Number(req.user.userId);

  try {
    const [rows] = await database.execute(
      `SELECT
        g.id AS game_id,
        g.name AS game_name,
        t.store_name,
        g.image AS image,
        MAX(gk.sold_at) AS owned_at,
        MAX(r.id) AS review_id,
        MAX(o.order_number) AS order_number
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
      INNER JOIN game_keys gk ON gk.id = oi.game_key_id
      LEFT JOIN reviews r ON r.game_id = oi.game_id AND r.user_id = o.user_id
       WHERE o.user_id = ?
         AND o.payment_status = 'PAID'
         AND gk.status = 'SOLD'
       GROUP BY g.id, g.name, t.store_name, g.image
       ORDER BY owned_at DESC`,
      [userId]
    );

    return res.json({
      success: true,
      data: rows.map((row) => ({
        game_id: Number(row.game_id),
        game_name: row.game_name,
        store_name: row.store_name,
        image: row.image || null,
        owned_at: row.owned_at,
        order_number: row.order_number,
        review_id: row.review_id ? Number(row.review_id) : null
      }))
    });
  } catch (error) {
    console.error('Customer library error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat library game customer' });
  }
}

async function getRecentOrders(req, res) {
  const userId = Number(req.user.userId);

  try {
    const [rows] = await database.execute(
      `SELECT id, order_number, total_amount, status, payment_status,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM orders
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 5`,
      [userId]
    );

    return res.json({ success: true, data: rows.map((row) => ({
      id: Number(row.id),
      order_number: row.order_number,
      total_amount: Number(row.total_amount || 0),
      status: row.status,
      payment_status: row.payment_status,
      created_at: row.created_at
    })) });
  } catch (error) {
    console.error('Customer recent orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat pesanan terbaru customer' });
  }
}

async function getMyGameKeys(req, res) {
  const userId = Number(req.user.userId);

  try {
    const [rows] = await database.execute(
      `SELECT g.name AS game_name,
              t.store_name,
              o.order_number,
              gk.license_key,
              DATE_FORMAT(gk.sold_at, '%Y-%m-%d %H:%i:%s') AS purchased_at
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       INNER JOIN game_keys gk ON gk.id = oi.game_key_id
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
       WHERE o.user_id = ?
         AND o.payment_status = 'PAID'
         AND gk.status = 'SOLD'
       ORDER BY gk.sold_at DESC`,
      [userId]
    );

    return res.json({ success: true, data: rows.map((row) => ({
      game_name: row.game_name,
      store_name: row.store_name,
      order_number: row.order_number,
      license_key: row.license_key,
      purchased_at: row.purchased_at
    })) });
  } catch (error) {
    console.error('Get customer game keys error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat game key customer' });
  }
}

async function openStore(req, res) {
  const result = await openStoreForCustomer(Number(req.user.userId), req.body || {});
  return res.status(result.status).json(result.payload);
}

async function getEwallets(req, res) {
  const result = await listCustomerEwallets(Number(req.user.userId));
  return res.status(result.status).json(result.payload);
}

async function linkEwallet(req, res) {
  const result = await linkCustomerEwallet(Number(req.user.userId), req.body || {});
  return res.status(result.status).json(result.payload);
}

async function unlinkEwallet(req, res) {
  const result = await unlinkCustomerEwallet(Number(req.user.userId), req.params.provider);
  return res.status(result.status).json(result.payload);
}

module.exports = {
  getDashboardSummary,
  getProfile,
  updateProfile,
  getLibrary,
  getRecentOrders,
  getMyGameKeys,
  openStore,
  getEwallets,
  linkEwallet,
  unlinkEwallet
};
