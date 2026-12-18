const database = require('../config/database');

const PERIOD_CONDITIONS = {
  all: '',
  today: ' AND {table}.created_at >= CURDATE()',
  '7d': ' AND {table}.created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)',
  '30d': ' AND {table}.created_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)'
};

function getPeriodCondition(period, table = 'o') {
  const template = PERIOD_CONDITIONS[period] ?? PERIOD_CONDITIONS.all;
  return template.replace('{table}', table);
}

function numberValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function integerValue(value) {
  return Math.trunc(numberValue(value));
}

function normalizeSummary(row) {
  return {
    total_users: integerValue(row.total_users),
    total_customers: integerValue(row.total_customers),
    total_store_admins: integerValue(row.total_store_admins),
    total_tenants: integerValue(row.total_tenants),
    active_tenants: integerValue(row.active_tenants),
    inactive_tenants: integerValue(row.inactive_tenants),
    suspended_tenants: integerValue(row.suspended_tenants),
    total_games: integerValue(row.total_games),
    total_orders: integerValue(row.total_orders),
    total_revenue: numberValue(row.total_revenue),
    total_payments: integerValue(row.total_payments),
    successful_payments: integerValue(row.successful_payments),
    pending_payments: integerValue(row.pending_payments),
    failed_payments: integerValue(row.failed_payments)
  };
}

async function getDashboardSummary(req, res) {
  const orderPeriodCondition = getPeriodCondition(req.query.period, 'o');
  const paymentPeriodCondition = getPeriodCondition(req.query.period, 'p');
  try {
    const [rows] = await database.execute(`
      SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM users WHERE role = 'CUSTOMER') AS total_customers,
        (SELECT COUNT(*) FROM users WHERE role = 'STORE_ADMIN') AS total_store_admins,
        (SELECT COUNT(*) FROM tenants) AS total_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'ACTIVE') AS active_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'INACTIVE') AS inactive_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'SUSPENDED') AS suspended_tenants,
        (SELECT COUNT(*) FROM games) AS total_games,
        (SELECT COUNT(*) FROM orders o WHERE 1 = 1${orderPeriodCondition}) AS total_orders,
        (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o
         WHERE o.payment_status = 'PAID' AND o.status <> 'CANCELLED'${orderPeriodCondition}) AS total_revenue,
        (SELECT COUNT(*) FROM payments p WHERE 1 = 1${paymentPeriodCondition}) AS total_payments,
        (SELECT COUNT(*) FROM payments p WHERE p.status = 'SUCCESS'${paymentPeriodCondition}) AS successful_payments,
        (SELECT COUNT(*) FROM payments p WHERE p.status = 'PENDING'${paymentPeriodCondition}) AS pending_payments,
        (SELECT COUNT(*) FROM payments p WHERE p.status = 'FAILED'${paymentPeriodCondition}) AS failed_payments
    `);

    return res.json({ success: true, data: normalizeSummary(rows[0] || {}) });
  } catch (error) {
    console.error('Superadmin summary error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat ringkasan dashboard' });
  }
}

async function getSales(req, res) {
  const periodCondition = getPeriodCondition(req.query.period, 'o');
  try {
    const [rows] = await database.execute(`
      SELECT DATE(o.created_at) AS date,
             COUNT(*) AS orders,
             COALESCE(SUM(o.total_amount), 0) AS revenue
      FROM orders o
      WHERE o.payment_status = 'PAID'
        AND o.status <> 'CANCELLED'${periodCondition}
      GROUP BY DATE(o.created_at)
      ORDER BY date ASC
    `);

    return res.json({
      success: true,
      data: rows.map(row => ({
        date: row.date instanceof Date ? row.date.toISOString().slice(0, 10) : String(row.date),
        orders: integerValue(row.orders),
        revenue: numberValue(row.revenue)
      }))
    });
  } catch (error) {
    console.error('Superadmin sales error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat grafik penjualan' });
  }
}

async function getTenants(req, res) {
  const periodCondition = getPeriodCondition(req.query.period, 'o');
  try {
    const [rows] = await database.execute(`
      SELECT t.id AS tenant_id,
             t.store_name,
             t.status,
             (SELECT COUNT(*) FROM games g WHERE g.tenant_id = t.id) AS total_games,
             (SELECT COUNT(DISTINCT o.id)
              FROM order_items oi
              INNER JOIN orders o ON o.id = oi.order_id
              WHERE oi.tenant_id = t.id${periodCondition}) AS total_orders,
             (SELECT COALESCE(SUM(oi.subtotal), 0)
              FROM order_items oi
              INNER JOIN orders o ON o.id = oi.order_id
              WHERE oi.tenant_id = t.id
                AND o.payment_status = 'PAID'
                AND o.status <> 'CANCELLED'${periodCondition}) AS total_sales
      FROM tenants t
      ORDER BY total_sales DESC, t.store_name ASC
    `);

    return res.json({
      success: true,
      data: rows.map(row => ({
        tenant_id: integerValue(row.tenant_id),
        store_name: row.store_name,
        status: row.status,
        total_games: integerValue(row.total_games),
        total_orders: integerValue(row.total_orders),
        total_sales: numberValue(row.total_sales)
      }))
    });
  } catch (error) {
    console.error('Superadmin tenants dashboard error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat ringkasan toko' });
  }
}

async function getRecentOrders(req, res) {
  const periodCondition = getPeriodCondition(req.query.period, 'o');
  try {
    const [rows] = await database.execute(`
      SELECT o.order_number,
             u.name AS customer_name,
             o.total_amount,
             o.payment_status,
             o.status,
             DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
      FROM orders o
      INNER JOIN users u ON u.id = o.user_id
      WHERE 1 = 1${periodCondition}
      ORDER BY o.created_at DESC
      LIMIT 10
    `);

    return res.json({
      success: true,
      data: rows.map(row => ({
        order_number: row.order_number,
        customer_name: row.customer_name,
        total_amount: numberValue(row.total_amount),
        payment_status: row.payment_status,
        status: row.status,
        created_at: row.created_at
      }))
    });
  } catch (error) {
    console.error('Superadmin recent orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat pesanan terbaru' });
  }
}

async function getTopGames(req, res) {
  const periodCondition = getPeriodCondition(req.query.period, 'o');
  try {
    const [rows] = await database.execute(`
      SELECT g.name AS game_name,
             t.store_name,
             COALESCE(SUM(oi.quantity), 0) AS units_sold,
             COALESCE(SUM(oi.subtotal), 0) AS total_sales
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN games g ON g.id = oi.game_id
      INNER JOIN tenants t ON t.id = oi.tenant_id
      WHERE o.payment_status = 'PAID'
        AND o.status <> 'CANCELLED'${periodCondition}
      GROUP BY g.id, g.name, t.store_name
      ORDER BY units_sold DESC, total_sales DESC
      LIMIT 5
    `);

    return res.json({
      success: true,
      data: rows.map(row => ({
        game_name: row.game_name,
        store_name: row.store_name,
        units_sold: integerValue(row.units_sold),
        total_sales: numberValue(row.total_sales)
      }))
    });
  } catch (error) {
    console.error('Superadmin top games error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat game terlaris' });
  }
}

async function getTopStores(req, res) {
  const periodCondition = getPeriodCondition(req.query.period, 'o');
  try {
    const [rows] = await database.execute(`
      SELECT t.store_name,
             COUNT(DISTINCT o.id) AS total_orders,
             COALESCE(SUM(oi.subtotal), 0) AS total_sales
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN tenants t ON t.id = oi.tenant_id
      WHERE o.payment_status = 'PAID'
        AND o.status <> 'CANCELLED'${periodCondition}
      GROUP BY t.id, t.store_name
      ORDER BY total_sales DESC
      LIMIT 5
    `);

    return res.json({
      success: true,
      data: rows.map(row => ({
        store_name: row.store_name,
        total_orders: integerValue(row.total_orders),
        total_sales: numberValue(row.total_sales)
      }))
    });
  } catch (error) {
    console.error('Superadmin top stores error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat toko terlaris' });
  }
}

module.exports = {
  getDashboardSummary,
  getSales,
  getTenants,
  getRecentOrders,
  getTopGames,
  getTopStores
};
