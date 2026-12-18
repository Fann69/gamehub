const database = require('../config/database');

const ORDER_STATUSES = ['PENDING', 'PROCESSING', 'COMPLETED', 'CANCELLED'];
const PAYMENT_STATUSES = ['UNPAID', 'PAID', 'FAILED', 'REFUNDED'];
const PAYMENT_METHODS = ['BANK_TRANSFER', 'E_WALLET', 'QRIS', 'CASH'];
const GROUPINGS = { day: 'DATE(o.created_at)', month: "DATE_FORMAT(o.created_at, '%Y-%m')" };

function number(value) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
function integer(value) { return Math.trunc(number(value)); }
function positiveId(value) { const parsed = Number(value); return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null; }
function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)); }

function normalizeFilters(input = {}) {
  const filters = { dateFrom: input.date_from || null, dateTo: input.date_to || null, tenantId: input.tenant_id ? positiveId(input.tenant_id) : null, gameId: input.game_id ? positiveId(input.game_id) : null, status: input.status && input.status !== 'ALL' ? input.status : null, paymentStatus: input.payment_status && input.payment_status !== 'ALL' ? input.payment_status : null, paymentMethod: input.payment_method && input.payment_method !== 'ALL' ? input.payment_method : null };
  if (filters.dateFrom && !validDate(filters.dateFrom)) return { error: 'Tanggal mulai tidak valid.' };
  if (filters.dateTo && !validDate(filters.dateTo)) return { error: 'Tanggal akhir tidak valid.' };
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) return { error: 'Tanggal mulai tidak boleh melewati tanggal akhir.' };
  if (filters.dateFrom && filters.dateTo) { const days = (Date.parse(`${filters.dateTo}T00:00:00Z`) - Date.parse(`${filters.dateFrom}T00:00:00Z`)) / 86400000; if (days > 366) return { error: 'Rentang laporan maksimal satu tahun.' }; }
  if (input.tenant_id && !filters.tenantId) return { error: 'Toko tidak valid.' };
  if (input.game_id && !filters.gameId) return { error: 'Game tidak valid.' };
  if (filters.status && !ORDER_STATUSES.includes(filters.status)) return { error: 'Status order tidak valid.' };
  if (filters.paymentStatus && !PAYMENT_STATUSES.includes(filters.paymentStatus)) return { error: 'Status pembayaran tidak valid.' };
  if (filters.paymentMethod && !PAYMENT_METHODS.includes(filters.paymentMethod)) return { error: 'Metode pembayaran tidak valid.' };
  return { filters };
}

function buildOrderConditions(filters, alias = 'o') {
  const conditions = [];
  const params = [];
  if (filters.dateFrom) { conditions.push(`${alias}.created_at >= ?`); params.push(`${filters.dateFrom} 00:00:00`); }
  if (filters.dateTo) { conditions.push(`${alias}.created_at < DATE_ADD(?, INTERVAL 1 DAY)`); params.push(`${filters.dateTo} 00:00:00`); }
  if (filters.status) { conditions.push(`${alias}.status = ?`); params.push(filters.status); }
  if (filters.paymentStatus) { conditions.push(`${alias}.payment_status = ?`); params.push(filters.paymentStatus); }
  if (filters.tenantId) { conditions.push(`EXISTS (SELECT 1 FROM order_items filter_tenant_oi WHERE filter_tenant_oi.order_id = ${alias}.id AND filter_tenant_oi.tenant_id = ?)`); params.push(filters.tenantId); }
  if (filters.gameId) { conditions.push(`EXISTS (SELECT 1 FROM order_items filter_game_oi WHERE filter_game_oi.order_id = ${alias}.id AND filter_game_oi.game_id = ?)`); params.push(filters.gameId); }
  if (filters.paymentMethod) { conditions.push(`EXISTS (SELECT 1 FROM payments filter_payment WHERE filter_payment.order_id = ${alias}.id AND filter_payment.payment_method = ?)`); params.push(filters.paymentMethod); }
  return { conditions, params };
}

function whereOf(conditions) { return conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''; }
function mapBasic(row) { return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value])); }

async function getSummary(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed;
  const { conditions, params } = buildOrderConditions(parsed.filters);
  const where = whereOf(conditions);
  const [rows] = await database.execute(`
    SELECT COUNT(*) AS total_orders,
      SUM(o.status = 'COMPLETED') AS completed_orders,
      SUM(o.status IN ('PENDING', 'PROCESSING')) AS pending_orders,
      SUM(o.status = 'CANCELLED') AS cancelled_orders,
      COALESCE(SUM(CASE WHEN o.payment_status = 'PAID' THEN o.total_amount ELSE 0 END), 0) AS total_revenue,
      (SELECT COUNT(*) FROM users WHERE role = 'CUSTOMER') AS total_customers,
      (SELECT COUNT(*) FROM tenants WHERE status = 'ACTIVE') AS active_tenants,
      (SELECT COUNT(*) FROM games) AS total_games,
      (SELECT COUNT(*) FROM payments p WHERE p.status = 'SUCCESS' AND EXISTS (SELECT 1 FROM orders po WHERE po.id = p.order_id ${where ? `AND ${conditions.join(' AND ').replace(/\bo\./g, 'po.')}` : ''})) AS successful_payments,
      (SELECT COUNT(*) FROM payments p WHERE p.status = 'PENDING' AND EXISTS (SELECT 1 FROM orders po WHERE po.id = p.order_id ${where ? `AND ${conditions.join(' AND ').replace(/\bo\./g, 'po.')}` : ''})) AS pending_payments,
      (SELECT COUNT(*) FROM payments p WHERE p.status = 'FAILED' AND EXISTS (SELECT 1 FROM orders po WHERE po.id = p.order_id ${where ? `AND ${conditions.join(' AND ').replace(/\bo\./g, 'po.')}` : ''})) AS failed_payments
    FROM orders o ${where}`, [...params, ...params, ...params, ...params]);
  return { data: { total_orders: integer(rows[0]?.total_orders), completed_orders: integer(rows[0]?.completed_orders), pending_orders: integer(rows[0]?.pending_orders), cancelled_orders: integer(rows[0]?.cancelled_orders), total_revenue: number(rows[0]?.total_revenue), successful_payments: integer(rows[0]?.successful_payments), pending_payments: integer(rows[0]?.pending_payments), failed_payments: integer(rows[0]?.failed_payments), total_customers: integer(rows[0]?.total_customers), active_tenants: integer(rows[0]?.active_tenants), total_games: integer(rows[0]?.total_games) } };
}

async function getSales(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed;
  const { conditions, params } = buildOrderConditions(parsed.filters); const grouping = GROUPINGS[input.group_by] || GROUPINGS.day;
  const [rows] = await database.execute(`SELECT ${grouping} AS period, COUNT(*) AS orders, COALESCE(SUM(o.total_amount), 0) AS revenue FROM orders o ${whereOf([...conditions, "o.payment_status = 'PAID'"])} GROUP BY ${grouping} ORDER BY period ASC`, params);
  return { data: rows.map((row) => ({ period: String(row.period).slice(0, 10), orders: integer(row.orders), revenue: number(row.revenue) })) };
}

async function getTenants(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed; const { filters } = parsed; const { conditions, params } = buildOrderConditions(filters); if (filters.tenantId) { conditions.push('oi.tenant_id = ?'); params.push(filters.tenantId); }
  const [rows] = await database.execute(`SELECT t.id AS tenant_id, t.store_name, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(oi.quantity), 0) AS items_sold, COALESCE(SUM(oi.subtotal), 0) AS revenue FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id INNER JOIN tenants t ON t.id = oi.tenant_id ${whereOf([...conditions, "o.payment_status = 'PAID'"])} GROUP BY t.id, t.store_name ORDER BY revenue DESC, t.store_name ASC`, params);
  return { data: rows.map((row) => ({ tenant_id: integer(row.tenant_id), store_name: row.store_name, orders: integer(row.orders), items_sold: integer(row.items_sold), revenue: number(row.revenue) })) };
}

async function getGames(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed; const { filters } = parsed; const { conditions, params } = buildOrderConditions(filters); if (filters.gameId) { conditions.push('oi.game_id = ?'); params.push(filters.gameId); }
  const [rows] = await database.execute(`SELECT g.id AS game_id, g.name AS game_name, t.store_name, COALESCE(SUM(oi.quantity), 0) AS items_sold, COALESCE(SUM(oi.subtotal), 0) AS revenue FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id INNER JOIN games g ON g.id = oi.game_id INNER JOIN tenants t ON t.id = oi.tenant_id ${whereOf([...conditions, "o.payment_status = 'PAID'"])} GROUP BY g.id, g.name, t.store_name ORDER BY items_sold DESC, revenue DESC LIMIT 100`, params);
  return { data: rows.map((row) => ({ game_id: integer(row.game_id), game_name: row.game_name, store_name: row.store_name, items_sold: integer(row.items_sold), revenue: number(row.revenue) })) };
}

async function getPayments(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed; const { filters } = parsed; const { conditions, params } = buildOrderConditions(filters);
  const [rows] = await database.execute(`SELECT p.payment_method, COUNT(*) AS total_transactions, SUM(p.status = 'SUCCESS') AS successful, SUM(p.status = 'FAILED') AS failed, COALESCE(SUM(CASE WHEN p.status = 'SUCCESS' THEN p.amount ELSE 0 END), 0) AS revenue FROM payments p INNER JOIN orders o ON o.id = p.order_id ${whereOf(conditions)} GROUP BY p.payment_method ORDER BY revenue DESC`, params);
  return { data: rows.map((row) => ({ payment_method: row.payment_method, total_transactions: integer(row.total_transactions), successful: integer(row.successful), failed: integer(row.failed), revenue: number(row.revenue) })) };
}

async function getCustomers(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed; const { conditions, params } = buildOrderConditions(parsed.filters);
  const [rows] = await database.execute(`SELECT u.id AS user_id, u.name AS customer_name, COUNT(DISTINCT o.id) AS orders, COUNT(DISTINCT oi.game_id) AS games, COALESCE(SUM(o.total_amount), 0) AS total_spent FROM orders o INNER JOIN users u ON u.id = o.user_id LEFT JOIN order_items oi ON oi.order_id = o.id ${whereOf([...conditions, "o.payment_status = 'PAID'", "u.role = 'CUSTOMER'"])} GROUP BY u.id, u.name ORDER BY total_spent DESC LIMIT 100`, params);
  return { data: rows.map((row) => ({ user_id: integer(row.user_id), customer_name: row.customer_name, orders: integer(row.orders), games: integer(row.games), total_spent: number(row.total_spent) })) };
}

async function getCategories(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed; const { conditions, params } = buildOrderConditions(parsed.filters);
  const [rows] = await database.execute(`SELECT c.id AS category_id, c.name AS category_name, COUNT(DISTINCT g.id) AS games, COALESCE(SUM(oi.quantity), 0) AS items_sold, COALESCE(SUM(oi.subtotal), 0) AS revenue FROM categories c LEFT JOIN games g ON g.category_id = c.id LEFT JOIN order_items oi ON oi.game_id = g.id LEFT JOIN orders o ON o.id = oi.order_id ${whereOf([...conditions, "(o.id IS NULL OR o.payment_status = 'PAID')"])} GROUP BY c.id, c.name ORDER BY revenue DESC, c.name ASC`, params);
  return { data: rows.map((row) => ({ category_id: integer(row.category_id), category_name: row.category_name, games: integer(row.games), items_sold: integer(row.items_sold), revenue: number(row.revenue) })) };
}

async function getOrders(input) {
  const parsed = normalizeFilters(input); if (parsed.error) return parsed; const { page = 1, limit = 20, exportAll = false } = input; const safePage = Math.max(1, Number.parseInt(page, 10) || 1); const safeLimit = Math.min(exportAll ? 10000 : 100, Math.max(1, Number.parseInt(limit, 10) || 20)); const base = buildOrderConditions(parsed.filters); const countWhere = whereOf(base.conditions); const detailConditions = [...base.conditions]; const detailParams = [...base.params]; if (parsed.filters.tenantId) { detailConditions.push('oi.tenant_id = ?'); detailParams.push(parsed.filters.tenantId); } if (parsed.filters.gameId) { detailConditions.push('oi.game_id = ?'); detailParams.push(parsed.filters.gameId); } const detailWhere = whereOf(detailConditions);
  const [countRows] = await database.execute(`SELECT COUNT(DISTINCT o.id) AS total FROM orders o ${countWhere}`, base.params);
  const [rows] = await database.execute(`SELECT o.id AS order_id, o.order_number, u.name AS customer_name, t.store_name, g.name AS game_name, oi.quantity, oi.subtotal, o.payment_status, o.status, DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at FROM orders o INNER JOIN users u ON u.id = o.user_id INNER JOIN order_items oi ON oi.order_id = o.id INNER JOIN games g ON g.id = oi.game_id INNER JOIN tenants t ON t.id = oi.tenant_id ${detailWhere} ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`, [...detailParams, safeLimit, (safePage - 1) * safeLimit]);
  const total = integer(countRows[0]?.total); return { data: rows.map((row) => ({ ...mapBasic(row), order_id: integer(row.order_id), quantity: integer(row.quantity), subtotal: number(row.subtotal) })), pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) } };
}

async function getOptions() { const [tenants] = await database.execute("SELECT id, store_name FROM tenants WHERE status <> 'SUSPENDED' ORDER BY store_name"); const [games] = await database.execute('SELECT id, name FROM games ORDER BY name'); return { tenants, games }; }

async function exportOrders(input) { const result = await getOrders({ ...input, page: 1, limit: 10000, exportAll: true }); if (result.pagination.total > 10000) return { error: 'Data terlalu besar untuk export langsung.' }; const header = ['Order Number', 'Customer', 'Store', 'Game', 'Quantity', 'Subtotal', 'Payment Status', 'Order Status', 'Created At']; const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`; const lines = [header.join(',')]; result.data.forEach((row) => lines.push([row.order_number, row.customer_name, row.store_name, row.game_name, row.quantity, row.subtotal, row.payment_status, row.status, row.created_at].map(escape).join(','))); return { csv: `\ufeff${lines.join('\r\n')}` };
}

module.exports = { normalizeFilters, getSummary, getSales, getTenants, getGames, getPayments, getCustomers, getCategories, getOrders, getOptions, exportOrders };
