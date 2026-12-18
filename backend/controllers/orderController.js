const database = require('../config/database');

function mapOrderRow(row) {
  const mapped = {
    id: Number(row.id),
    order_number: row.order_number,
    total_amount: Number(row.total_amount || 0),
    status: row.status,
    payment_status: row.payment_status,
    created_at: row.created_at
  };
  if (row.payment_id !== undefined) {
    mapped.payment_id = row.payment_id ? Number(row.payment_id) : null;
    mapped.payment_status_detail = row.payment_status_detail || null;
    mapped.customer_confirmed_at = row.customer_confirmed_at || null;
    mapped.can_decide_payment = Boolean(row.can_decide_payment);
  }
  return mapped;
}

async function listMyOrders(req, res) {
  try {
    const [rows] = await database.execute(
      `SELECT id, order_number, total_amount, status, payment_status,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM orders
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [req.user.userId]
    );

    return res.json({ success: true, data: rows.map(mapOrderRow) });
  } catch (error) {
    console.error('List my orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil daftar pesanan.' });
  }
}

async function getMyOrder(req, res) {
  const orderId = Number(req.params.id);
  if (!orderId || orderId <= 0) {
    return res.status(400).json({ success: false, message: 'ID pesanan tidak valid.' });
  }

  try {
    const [orderRows] = await database.execute(
      `SELECT o.id, o.order_number, o.user_id, o.total_amount, o.status, o.payment_status,
              DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              u.name AS customer_name, u.email AS customer_email
       FROM orders o
       INNER JOIN users u ON u.id = o.user_id
       WHERE o.id = ? AND o.user_id = ?
       LIMIT 1`,
      [orderId, req.user.userId]
    );

    if (!orderRows.length) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    }

    const orderRow = orderRows[0];
    const [itemRows] = await database.execute(
      `SELECT oi.id,
              oi.tenant_id,
              t.store_name,
              oi.game_id,
              g.name AS game_name,
              oi.game_key_id,
              oi.quantity,
              oi.price,
              oi.subtotal
       FROM order_items oi
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
       WHERE oi.order_id = ?
       ORDER BY t.store_name ASC, g.name ASC`,
      [orderId]
    );

    return res.json({
      success: true,
      data: {
        id: Number(orderRow.id),
        order_number: orderRow.order_number,
        customer_name: orderRow.customer_name,
        customer_email: orderRow.customer_email,
        total_amount: Number(orderRow.total_amount || 0),
        status: orderRow.status,
        payment_status: orderRow.payment_status,
        created_at: orderRow.created_at,
        items: itemRows.map((item) => ({
          id: Number(item.id),
          tenant_id: Number(item.tenant_id),
          store_name: item.store_name,
          game_id: Number(item.game_id),
          game_name: item.game_name,
          quantity: Number(item.quantity),
          price: Number(item.price || 0),
          subtotal: Number(item.subtotal || 0)
        }))
      }
    });
  } catch (error) {
    console.error('Get my order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil detail pesanan.' });
  }
}

async function listStoreOrders(req, res) {
  try {
    const [rows] = await database.execute(
            `SELECT DISTINCT o.id, o.order_number, o.total_amount, o.status, o.payment_status,
              (SELECT p.id FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_id,
              (SELECT p.status FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_status_detail,
          (SELECT p.customer_confirmed_at FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS customer_confirmed_at,
              NOT EXISTS (SELECT 1 FROM order_items foreign_items WHERE foreign_items.order_id = o.id AND foreign_items.tenant_id <> ?) AS can_decide_payment,
              DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              u.name AS customer_name,
              u.email AS customer_email
       FROM orders o
       INNER JOIN users u ON u.id = o.user_id
       INNER JOIN order_items oi ON oi.order_id = o.id
       WHERE oi.tenant_id = ?
       ORDER BY o.created_at DESC`,
      [req.tenantId, req.tenantId]
    );

    return res.json({ success: true, data: rows.map(mapOrderRow) });
  } catch (error) {
    console.error('List store orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil pesanan toko.' });
  }
}

async function getStoreOrder(req, res) {
  const orderId = Number(req.params.id);
  if (!orderId || orderId <= 0) {
    return res.status(400).json({ success: false, message: 'ID pesanan tidak valid.' });
  }

  try {
    const [orderRows] = await database.execute(
            `SELECT o.id, o.order_number, o.total_amount, o.status, o.payment_status,
              (SELECT p.id FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_id,
              (SELECT p.status FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_status_detail,
              NOT EXISTS (SELECT 1 FROM order_items foreign_items WHERE foreign_items.order_id = o.id AND foreign_items.tenant_id <> ?) AS can_decide_payment,
              DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              u.name AS customer_name, u.email AS customer_email
       FROM orders o
       INNER JOIN users u ON u.id = o.user_id
       INNER JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = ? AND oi.tenant_id = ?
       LIMIT 1`,
      [req.tenantId, orderId, req.tenantId]
    );

    if (!orderRows.length) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan untuk toko Anda.' });
    }

    const [itemRows] = await database.execute(
      `SELECT oi.id,
              oi.tenant_id,
              t.store_name,
              oi.game_id,
              g.name AS game_name,
              oi.quantity,
              oi.price,
              oi.subtotal
       FROM order_items oi
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
       WHERE oi.order_id = ? AND oi.tenant_id = ?
       ORDER BY g.name ASC`,
      [orderId, req.tenantId]
    );

    return res.json({
      success: true,
      data: {
        id: Number(orderRows[0].id),
        order_number: orderRows[0].order_number,
        total_amount: Number(orderRows[0].total_amount || 0),
          status: orderRows[0].status,
        payment_status: orderRows[0].payment_status,
        payment_id: orderRows[0].payment_id ? Number(orderRows[0].payment_id) : null,
        payment_status_detail: orderRows[0].payment_status_detail || null,
          customer_confirmed_at: orderRows[0].customer_confirmed_at || null,
        can_decide_payment: Boolean(orderRows[0].can_decide_payment),
        created_at: orderRows[0].created_at,
        customer_name: orderRows[0].customer_name,
        customer_email: orderRows[0].customer_email,
        items: itemRows.map((item) => ({
          id: Number(item.id),
          tenant_id: Number(item.tenant_id),
          store_name: item.store_name,
          game_name: item.game_name,
          quantity: Number(item.quantity),
          price: Number(item.price || 0),
          subtotal: Number(item.subtotal || 0)
        }))
      }
    });
  } catch (error) {
    console.error('Get store order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil detail pesanan toko.' });
  }
}

async function listAdminOrders(req, res) {
  try {
    const [rows] = await database.execute(
      `SELECT o.id, o.order_number, o.total_amount, o.status, o.payment_status,
              DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              u.name AS customer_name, u.email AS customer_email
       FROM orders o
       INNER JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC`
    );

    return res.json({ success: true, data: rows.map(mapOrderRow) });
  } catch (error) {
    console.error('List admin orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil daftar pesanan.' });
  }
}

async function getAdminOrder(req, res) {
  const orderId = Number(req.params.id);
  if (!orderId || orderId <= 0) {
    return res.status(400).json({ success: false, message: 'ID pesanan tidak valid.' });
  }

  try {
    const [orderRows] = await database.execute(
      `SELECT o.id, o.order_number, o.total_amount, o.status, o.payment_status,
              DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              u.name AS customer_name, u.email AS customer_email
       FROM orders o
       INNER JOIN users u ON u.id = o.user_id
       WHERE o.id = ?
       LIMIT 1`,
      [orderId]
    );

    if (!orderRows.length) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    }

    const [itemRows] = await database.execute(
      `SELECT oi.id,
              oi.tenant_id,
              t.store_name,
              oi.game_id,
              g.name AS game_name,
              oi.quantity,
              oi.price,
              oi.subtotal
       FROM order_items oi
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
       WHERE oi.order_id = ?
       ORDER BY t.store_name ASC, g.name ASC`,
      [orderId]
    );

    return res.json({
      success: true,
      data: {
        id: Number(orderRows[0].id),
        order_number: orderRows[0].order_number,
        customer_name: orderRows[0].customer_name,
        customer_email: orderRows[0].customer_email,
        total_amount: Number(orderRows[0].total_amount || 0),
        status: orderRows[0].status,
        payment_status: orderRows[0].payment_status,
        created_at: orderRows[0].created_at,
        items: itemRows.map((item) => ({
          id: Number(item.id),
          tenant_id: Number(item.tenant_id),
          store_name: item.store_name,
          game_name: item.game_name,
          quantity: Number(item.quantity),
          price: Number(item.price || 0),
          subtotal: Number(item.subtotal || 0)
        }))
      }
    });
  } catch (error) {
    console.error('Get admin order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil detail pesanan.' });
  }
}

module.exports = {
  listMyOrders,
  getMyOrder,
  listStoreOrders,
  getStoreOrder,
  listAdminOrders,
  getAdminOrder
};
