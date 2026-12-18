const database = require('../config/database');

const PERIOD_CONDITIONS = {
  all: '',
  today: ' AND o.created_at >= CURDATE()',
  '7d': ' AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)',
  '30d': ' AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)'
};

function getPeriodCondition(period) {
  return PERIOD_CONDITIONS[period] ?? PERIOD_CONDITIONS.all;
}

function parseNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeSummary(row, tenantId) {
  return {
    tenant_id: Number(tenantId),
    total_games: Number(row.total_games || 0),
    total_keys: Number(row.total_keys || 0),
    available_keys: Number(row.available_keys || 0),
    reserved_keys: Number(row.reserved_keys || 0),
    sold_keys: Number(row.sold_keys || 0),
    total_orders: Number(row.total_orders || 0),
    paid_orders: Number(row.paid_orders || 0),
    total_revenue: parseNumber(row.total_revenue),
    today_revenue: parseNumber(row.today_revenue),
    pending_orders: Number(row.pending_orders || 0),
    paid_today: Number(row.paid_today || 0)
  };
}

async function getSummary(req, res) {
  const tenantId = Number(req.tenantId);
  if (!tenantId) {
    return res.status(403).json({ success: false, message: 'Akun admin belum terhubung dengan toko' });
  }

  try {
    const [rows] = await database.execute(
      `SELECT
        (SELECT COUNT(*) FROM games g WHERE g.tenant_id = ?) AS total_games,
        (SELECT COUNT(*) FROM game_keys gk INNER JOIN games g ON g.id = gk.game_id WHERE g.tenant_id = ?) AS total_keys,
        (SELECT COUNT(*) FROM game_keys gk INNER JOIN games g ON g.id = gk.game_id WHERE g.tenant_id = ? AND gk.status = 'AVAILABLE') AS available_keys,
        (SELECT COUNT(*) FROM game_keys gk INNER JOIN games g ON g.id = gk.game_id WHERE g.tenant_id = ? AND gk.status = 'RESERVED') AS reserved_keys,
        (SELECT COUNT(*) FROM game_keys gk INNER JOIN games g ON g.id = gk.game_id WHERE g.tenant_id = ? AND gk.status = 'SOLD') AS sold_keys,
        (SELECT COUNT(DISTINCT o.id) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.tenant_id = ?) AS total_orders,
        (SELECT COUNT(DISTINCT o.id) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.tenant_id = ? AND o.payment_status = 'PAID' AND o.status <> 'CANCELLED') AS paid_orders,
        (SELECT COALESCE(SUM(oi.subtotal), 0) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.tenant_id = ? AND o.payment_status = 'PAID' AND o.status <> 'CANCELLED') AS total_revenue,
        (SELECT COALESCE(SUM(oi.subtotal), 0) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.tenant_id = ? AND o.payment_status = 'PAID' AND o.status <> 'CANCELLED' AND DATE(o.created_at) = CURDATE()) AS today_revenue,
        (SELECT COUNT(DISTINCT o.id) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.tenant_id = ? AND o.payment_status IN ('UNPAID', 'FAILED')) AS pending_orders,
        (SELECT COUNT(DISTINCT o.id) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.tenant_id = ? AND o.payment_status = 'PAID' AND DATE(o.created_at) = CURDATE()) AS paid_today`,
      [tenantId, tenantId, tenantId, tenantId, tenantId, tenantId, tenantId, tenantId, tenantId, tenantId, tenantId]
    );

    return res.json({ success: true, data: normalizeSummary(rows[0] || {}, tenantId) });
  } catch (error) {
    console.error('Store summary error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat ringkasan toko' });
  }
}

async function getSales(req, res) {
  const tenantId = Number(req.tenantId);
  const periodCondition = getPeriodCondition(req.query.period);

  try {
    const [rows] = await database.execute(
      `SELECT DATE(o.created_at) AS date,
              COUNT(DISTINCT o.id) AS orders,
              COALESCE(SUM(oi.subtotal), 0) AS revenue
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE oi.tenant_id = ?
         AND o.payment_status = 'PAID'
         AND o.status <> 'CANCELLED'${periodCondition}
       GROUP BY DATE(o.created_at)
       ORDER BY date ASC`,
      [tenantId]
    );

    return res.json({
      success: true,
      data: rows.map((row) => ({
        date: row.date ? String(row.date) : null,
        orders: Number(row.orders || 0),
        revenue: parseNumber(row.revenue)
      }))
    });
  } catch (error) {
    console.error('Store sales error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat grafik penjualan toko' });
  }
}

async function getTopGames(req, res) {
  const tenantId = Number(req.tenantId);
  const periodCondition = getPeriodCondition(req.query.period);

  try {
    const [rows] = await database.execute(
      `SELECT g.name AS game_name,
              COALESCE(SUM(oi.quantity), 0) AS units_sold,
              COALESCE(SUM(oi.subtotal), 0) AS total_sales
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       INNER JOIN games g ON g.id = oi.game_id
       WHERE oi.tenant_id = ?
         AND o.payment_status = 'PAID'
         AND o.status <> 'CANCELLED'${periodCondition}
       GROUP BY g.id, g.name
       ORDER BY units_sold DESC, total_sales DESC
       LIMIT 5`,
      [tenantId]
    );

    return res.json({
      success: true,
      data: rows.map((row) => ({
        game_name: row.game_name,
        units_sold: Number(row.units_sold || 0),
        total_sales: parseNumber(row.total_sales)
      }))
    });
  } catch (error) {
    console.error('Store top games error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat game terlaris toko' });
  }
}

async function getRecentOrders(req, res) {
  const tenantId = Number(req.tenantId);
  const periodCondition = getPeriodCondition(req.query.period);

  try {
    const [rows] = await database.execute(
      `SELECT DISTINCT o.id, o.order_number,
              u.name AS customer_name,
              o.total_amount,
              o.payment_status,
              o.status,
              DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       INNER JOIN users u ON u.id = o.user_id
       WHERE oi.tenant_id = ?${periodCondition}
       ORDER BY o.created_at DESC
       LIMIT 10`,
      [tenantId]
    );

    return res.json({
      success: true,
      data: rows.map((row) => ({
        id: Number(row.id),
        order_number: row.order_number,
        customer_name: row.customer_name,
        total_amount: parseNumber(row.total_amount),
        payment_status: row.payment_status,
        status: row.status,
        created_at: row.created_at
      }))
    });
  } catch (error) {
    console.error('Store recent orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat pesanan toko' });
  }
}

async function getInventory(req, res) {
  const tenantId = Number(req.tenantId);

  try {
    const [rows] = await database.execute(
      `SELECT g.id,
              g.name AS game_name,
              g.status,
              g.stock,
              (SELECT COUNT(*) FROM game_keys gk WHERE gk.game_id = g.id AND gk.status = 'AVAILABLE') AS available_keys,
              (SELECT COUNT(*) FROM game_keys gk WHERE gk.game_id = g.id AND gk.status = 'RESERVED') AS reserved_keys,
              (SELECT COUNT(*) FROM game_keys gk WHERE gk.game_id = g.id AND gk.status = 'SOLD') AS sold_keys,
              (SELECT COALESCE(SUM(oi.quantity), 0)
               FROM order_items oi
               INNER JOIN orders o ON o.id = oi.order_id
               WHERE oi.game_id = g.id
                 AND o.payment_status = 'PAID'
                 AND o.status <> 'CANCELLED') AS units_sold
       FROM games g
       WHERE g.tenant_id = ?
       ORDER BY g.name ASC`,
      [tenantId]
    );

    return res.json({
      success: true,
      data: rows.map((row) => ({
        id: Number(row.id),
        game_name: row.game_name,
        status: row.status,
        stock: Number(row.stock || 0),
        available_keys: Number(row.available_keys || 0),
        reserved_keys: Number(row.reserved_keys || 0),
        sold_keys: Number(row.sold_keys || 0),
        units_sold: Number(row.units_sold || 0)
      }))
    });
  } catch (error) {
    console.error('Store inventory error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat inventaris toko' });
  }
}

module.exports = {
  getSummary,
  getSales,
  getTopGames,
  getRecentOrders,
  getInventory
};
