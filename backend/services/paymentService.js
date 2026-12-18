const database = require('../config/database');
const { createPaymentSuccessNotification, createPaymentFailedNotification, createActivityLog } = require('./notificationService');

const PAYMENT_CHANNELS = {
  BANK_TRANSFER: new Set(['BCA', 'BRI', 'BNI', 'Mandiri']),
  E_WALLET: new Set(['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja']),
  QRIS: new Set(['QRIS'])
};
const DEFAULT_PAYMENT_CHANNELS = {
  BANK_TRANSFER: 'BCA',
  E_WALLET: 'GoPay',
  QRIS: 'QRIS'
};
const ALLOWED_PAYMENT_METHODS = new Set(Object.keys(PAYMENT_CHANNELS));

function normalizeMoney(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? Math.round(number) : 0;
}

function mapPaymentRow(row) {
  if (!row) return null;

  return {
    id: Number(row.id),
    order_id: Number(row.order_id),
    payment_method: row.payment_method,
    payment_channel: row.payment_channel,
    customer_confirmed_at: row.customer_confirmed_at,
    transaction_id: row.transaction_id,
    amount: Number(row.amount || 0),
    status: row.status,
    paid_at: row.paid_at ? row.paid_at : null,
    created_at: row.created_at
  };
}

async function getOrderContext(connection, orderId, userId = null) {
  const query = userId !== null
    ? 'SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1'
    : 'SELECT * FROM orders WHERE id = ? LIMIT 1';
  const params = userId !== null ? [orderId, userId] : [orderId];
  const [rows] = await connection.execute(query, params);
  return rows[0] || null;
}

async function getNextPaymentTransactionId(connection) {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const pattern = `PAY-${today}-%`;
  const [rows] = await connection.execute(
    'SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(transaction_id, "-", -1) AS UNSIGNED)), 0) + 1 AS next_number FROM payments WHERE transaction_id LIKE ?',
    [pattern]
  );
  const nextNumber = Number(rows[0]?.next_number || 1);
  return `PAY-${today}-${String(nextNumber).padStart(6, '0')}`;
}

async function getOrderPaymentByOrderId(orderId, userId) {
  const connection = await database.getConnection();

  try {
    const order = await getOrderContext(connection, orderId, userId);
    if (!order) {
      return { status: 404, payload: { success: false, message: 'Pesanan tidak ditemukan.' } };
    }

    const [paymentRows] = await connection.execute(
      'SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1',
      [orderId]
    );
    const [storeRows] = await connection.execute(
      `SELECT DISTINCT t.id, t.store_name, t.bank_name, t.bank_account, t.bank_account_name,
              t.ewallet_name, t.ewallet_account, t.qris_image
       FROM order_items oi INNER JOIN tenants t ON t.id = oi.tenant_id
       WHERE oi.order_id = ? ORDER BY t.store_name`,
      [orderId]
    );

    return {
      status: 200,
      payload: {
        success: true,
        data: {
          order_id: Number(order.id),
          order_number: order.order_number,
          amount: Number(order.total_amount || 0),
          order_status: order.status,
          payment_status: order.payment_status,
          payment_accounts: storeRows.map((store) => ({
            tenant_id: Number(store.id), store_name: store.store_name,
            bank_name: store.bank_name, bank_account: store.bank_account,
            bank_account_name: store.bank_account_name, ewallet_name: store.ewallet_name,
            ewallet_account: store.ewallet_account, qris_image: store.qris_image
          })),
          payment: paymentRows[0] ? mapPaymentRow(paymentRows[0]) : null
        }
      }
    };
  } finally {
    connection.release();
  }
}

async function confirmPaymentSubmitted(paymentId, userId) {
  const connection = await database.getConnection();
  try {
    const [result] = await connection.execute(
      `UPDATE payments p INNER JOIN orders o ON o.id = p.order_id
       SET p.customer_confirmed_at = COALESCE(p.customer_confirmed_at, NOW())
       WHERE p.id = ? AND o.user_id = ? AND p.status = 'PENDING'`,
      [paymentId, userId]
    );
    if (!result.affectedRows) return { status: 404, payload: { success: false, message: 'Pembayaran tidak ditemukan atau sudah diproses.' } };
    return { status: 200, payload: { success: true, message: 'Konfirmasi pembayaran diterima. Menunggu verifikasi admin toko.' } };
  } finally { connection.release(); }
}

async function createPaymentForOrder(userId, payload = {}) {
  const connection = await database.getConnection();

  try {
    const orderId = Number(payload.order_id);
    const paymentMethod = String(payload.payment_method || '').trim().toUpperCase();
    const rawChannel = payload.payment_channel === undefined || payload.payment_channel === null
      ? ''
      : String(payload.payment_channel).trim();

    if (!orderId || orderId <= 0) {
      return { status: 400, payload: { success: false, message: 'ID pesanan tidak valid.' } };
    }

    if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
      return { status: 400, payload: { success: false, message: 'Metode pembayaran tidak valid.' } };
    }
    const paymentChannel = rawChannel || DEFAULT_PAYMENT_CHANNELS[paymentMethod] || '';
    if (!PAYMENT_CHANNELS[paymentMethod].has(paymentChannel)) {
      return { status: 400, payload: { success: false, message: 'Channel pembayaran tidak valid.' } };
    }

    const order = await getOrderContext(connection, orderId, userId);
    if (!order) {
      return { status: 404, payload: { success: false, message: 'Pesanan tidak ditemukan.' } };
    }

    if (order.status === 'CANCELLED') {
      return { status: 400, payload: { success: false, message: 'Pesanan sudah dibatalkan.' } };
    }

    if (order.payment_status === 'PAID') {
      return { status: 409, payload: { success: false, message: 'Pesanan ini sudah dibayar.' } };
    }

    const [existingRows] = await connection.execute(
      'SELECT id, status FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1',
      [orderId]
    );
    if (existingRows.length && existingRows[0].status === 'PENDING') {
      return {
        status: 409,
        payload: {
          success: false,
          message: 'Pembayaran untuk pesanan ini sudah dibuat dan masih menunggu diproses.'
        }
      };
    }

    const amount = normalizeMoney(order.total_amount);
    const transactionId = await getNextPaymentTransactionId(connection);

    const [result] = await connection.execute(
      'INSERT INTO payments (order_id, payment_method, payment_channel, transaction_id, amount, status) VALUES (?, ?, ?, ?, ?, "PENDING")',
      [orderId, paymentMethod, paymentChannel, transactionId, amount]
    );

    const [paymentRows] = await connection.execute(
      'SELECT * FROM payments WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    return {
      status: 201,
      payload: {
        success: true,
        message: 'Pembayaran berhasil dibuat.',
        data: {
          id: Number(paymentRows[0].id),
          order_id: Number(orderId),
          order_number: order.order_number,
          payment_method: paymentRows[0].payment_method,
          payment_channel: paymentRows[0].payment_channel,
          transaction_id: paymentRows[0].transaction_id,
          amount: Number(paymentRows[0].amount || 0),
          status: paymentRows[0].status,
          paid_at: null,
          created_at: paymentRows[0].created_at
        }
      }
    };
  } catch (error) {
    console.error('Create payment error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal membuat pembayaran.' } };
  } finally {
    connection.release();
  }
}

async function processSuccessfulPayment(paymentId, userId, tenantId = null) {
  const connection = await database.getConnection();

  try {
    await connection.beginTransaction();

    const [paymentRows] = await connection.execute(
      `SELECT p.*, o.user_id, o.order_number, o.total_amount, o.status AS order_status, o.payment_status
       FROM payments p
       INNER JOIN orders o ON o.id = p.order_id
      WHERE p.id = ? AND ${tenantId !== null ? 'EXISTS (SELECT 1 FROM order_items ownership WHERE ownership.order_id = o.id AND ownership.tenant_id = ?) AND NOT EXISTS (SELECT 1 FROM order_items foreign_items WHERE foreign_items.order_id = o.id AND foreign_items.tenant_id <> ?)' : 'o.user_id = ?'}
       LIMIT 1 FOR UPDATE`,
          tenantId !== null ? [paymentId, tenantId, tenantId] : [paymentId, userId]
    );

    const payment = paymentRows[0];
    if (!payment) {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: 'Pembayaran tidak ditemukan.' } };
    }

    if (payment.status === 'SUCCESS') {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Pembayaran sudah berhasil.' } };
    }

    if (payment.status !== 'PENDING') {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Pembayaran tidak dapat diproses.' } };
    }

    const [orderRows] = await connection.execute(
      'SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE',
      [payment.order_id]
    );
    const order = orderRows[0];
    if (!order) {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: 'Order tidak ditemukan.' } };
    }

    if (Number(order.total_amount || 0) !== normalizeMoney(payment.amount)) {
      await connection.rollback();
      return { status: 400, payload: { success: false, message: 'Jumlah pembayaran tidak sesuai order.' } };
    }

    const [itemRows] = await connection.execute(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY id FOR UPDATE',
      [payment.order_id]
    );

    const keyIds = itemRows
      .filter((item) => item.game_key_id)
      .map((item) => Number(item.game_key_id));

    if (!keyIds.length) {
      await connection.rollback();
      return { status: 400, payload: { success: false, message: 'Tidak ada game key yang terkait dengan order ini.' } };
    }

    const [keyRows] = await connection.execute(
      `SELECT * FROM game_keys WHERE id IN (${keyIds.map(() => '?').join(',')}) ORDER BY id FOR UPDATE`,
      keyIds
    );

    if (keyRows.length !== keyIds.length) {
      await connection.rollback();
      return { status: 400, payload: { success: false, message: 'Beberapa game key tidak valid untuk order ini.' } };
    }

    const invalidKey = keyRows.find((keyRow) => keyRow.status !== 'RESERVED');
    if (invalidKey) {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Game key belum dalam status reserved.' } };
    }

    await connection.execute(
      'UPDATE payments SET status = ?, paid_at = NOW() WHERE id = ?',
      ['SUCCESS', paymentId]
    );

    await connection.execute(
      'UPDATE orders SET payment_status = ?, status = ? WHERE id = ?',
      ['PAID', 'PROCESSING', payment.order_id]
    );

    await connection.execute(
      `UPDATE game_keys SET status = 'SOLD', sold_at = NOW() WHERE id IN (${keyIds.map(() => '?').join(',')}) AND status = 'RESERVED'`,
      keyIds
    );

    await connection.execute(
      'UPDATE orders SET status = ? WHERE id = ? AND payment_status = ?',
      ['COMPLETED', payment.order_id, 'PAID']
    );

    const gameIds = [...new Set(itemRows.map((item) => Number(item.game_id)).filter(Boolean))];
    const [gameRows] = await connection.execute(`SELECT name FROM games WHERE id IN (${gameIds.map(() => '?').join(',')})`, gameIds);
    await createPaymentSuccessNotification(connection, {
      orderId: payment.order_id,
      userId: payment.user_id,
      orderNumber: payment.order_number,
      gameNames: gameRows.map((row) => row.name)
    });
    await createActivityLog(connection, {
      userId: payment.user_id,
      action: 'PAYMENT_SUCCESS',
      entityType: 'ORDER',
      entityId: payment.order_id,
      description: `Pembayaran order ${payment.order_number} berhasil`
    });

    await connection.commit();

    const [updatedPaymentRows] = await connection.execute('SELECT * FROM payments WHERE id = ? LIMIT 1', [paymentId]);
    const [updatedOrderRows] = await connection.execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [payment.order_id]);

    return {
      status: 200,
      payload: {
        success: true,
        message: 'Pembayaran berhasil diproses.',
        data: {
          payment: mapPaymentRow(updatedPaymentRows[0]),
          order: {
            id: Number(updatedOrderRows[0].id),
            order_number: updatedOrderRows[0].order_number,
            status: updatedOrderRows[0].status,
            payment_status: updatedOrderRows[0].payment_status,
            total_amount: Number(updatedOrderRows[0].total_amount || 0)
          }
        }
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Process successful payment error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal memproses pembayaran.' } };
  } finally {
    connection.release();
  }
}

async function processFailedPayment(paymentId, userId, tenantId = null) {
  const connection = await database.getConnection();

  try {
    await connection.beginTransaction();

    const [paymentRows] = await connection.execute(
      `SELECT p.*, o.user_id, o.order_number, o.total_amount, o.status AS order_status, o.payment_status
       FROM payments p
       INNER JOIN orders o ON o.id = p.order_id
      WHERE p.id = ? AND ${tenantId !== null ? 'EXISTS (SELECT 1 FROM order_items ownership WHERE ownership.order_id = o.id AND ownership.tenant_id = ?) AND NOT EXISTS (SELECT 1 FROM order_items foreign_items WHERE foreign_items.order_id = o.id AND foreign_items.tenant_id <> ?)' : 'o.user_id = ?'}
       LIMIT 1 FOR UPDATE`,
          tenantId !== null ? [paymentId, tenantId, tenantId] : [paymentId, userId]
    );

    const payment = paymentRows[0];
    if (!payment) {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: 'Pembayaran tidak ditemukan.' } };
    }

    if (payment.status !== 'PENDING') {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Pembayaran tidak dapat digagalkan.' } };
    }

    const [itemRows] = await connection.execute(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY id FOR UPDATE',
      [payment.order_id]
    );

    const keyIds = itemRows
      .filter((item) => item.game_key_id)
      .map((item) => Number(item.game_key_id));

    if (keyIds.length) {
      await connection.execute(
        `UPDATE game_keys SET status = 'AVAILABLE', sold_at = NULL WHERE id IN (${keyIds.map(() => '?').join(',')}) AND status = 'RESERVED'`,
        keyIds
      );
    }

    await connection.execute(
      'UPDATE payments SET status = ?, paid_at = NULL WHERE id = ?',
      ['FAILED', paymentId]
    );

    await connection.execute(
      'UPDATE orders SET payment_status = ?, status = ? WHERE id = ?',
      ['UNPAID', 'PENDING', payment.order_id]
    );

    await createPaymentFailedNotification(connection, {
      orderId: payment.order_id,
      userId: payment.user_id,
      orderNumber: payment.order_number
    });
    await createActivityLog(connection, {
      userId: payment.user_id,
      action: 'PAYMENT_FAILED',
      entityType: 'ORDER',
      entityId: payment.order_id,
      description: `Pembayaran order ${payment.order_number} gagal`
    });

    await connection.commit();

    const [updatedPaymentRows] = await connection.execute('SELECT * FROM payments WHERE id = ? LIMIT 1', [paymentId]);
    const [updatedOrderRows] = await connection.execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [payment.order_id]);

    return {
      status: 200,
      payload: {
        success: true,
        message: 'Pembayaran gagal dan key sudah dikembalikan ke stok.',
        data: {
          payment: mapPaymentRow(updatedPaymentRows[0]),
          order: {
            id: Number(updatedOrderRows[0].id),
            order_number: updatedOrderRows[0].order_number,
            status: updatedOrderRows[0].status,
            payment_status: updatedOrderRows[0].payment_status,
            total_amount: Number(updatedOrderRows[0].total_amount || 0)
          }
        }
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Process failed payment error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal memproses pembayaran gagal.' } };
  } finally {
    connection.release();
  }
}

async function getOrderKeysForCustomer(orderId, userId) {
  const connection = await database.getConnection();

  try {
    const order = await getOrderContext(connection, orderId, userId);
    if (!order) {
      return { status: 404, payload: { success: false, message: 'Pesanan tidak ditemukan.' } };
    }

    const [rows] = await connection.execute(
      `SELECT gk.id, gk.license_key, g.name AS game_name, t.store_name, o.order_number,
              DATE_FORMAT(gk.sold_at, '%Y-%m-%d %H:%i:%s') AS purchased_at
       FROM order_items oi
       INNER JOIN game_keys gk ON gk.id = oi.game_key_id
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE oi.order_id = ?
         AND o.user_id = ?
         AND o.payment_status = 'PAID'
         AND gk.status = 'SOLD'`,
      [orderId, userId]
    );

    return {
      status: 200,
      payload: {
        success: true,
        data: rows.map((row) => ({
          order_number: row.order_number,
          game_name: row.game_name,
          store_name: row.store_name,
          license_key: row.license_key,
          purchased_at: row.purchased_at
        }))
      }
    };
  } finally {
    connection.release();
  }
}

async function getMyPurchasedKeys(userId) {
  const connection = await database.getConnection();

  try {
    const [rows] = await connection.execute(
      `SELECT o.order_number, g.name AS game_name, t.store_name, gk.license_key,
              DATE_FORMAT(gk.sold_at, '%Y-%m-%d %H:%i:%s') AS purchased_at
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       INNER JOIN game_keys gk ON gk.id = oi.game_key_id
       INNER JOIN games g ON g.id = oi.game_id
       INNER JOIN tenants t ON t.id = oi.tenant_id
       WHERE o.user_id = ?
         AND o.payment_status = 'PAID'
         AND gk.status = 'SOLD'
       ORDER BY gk.sold_at DESC` ,
      [userId]
    );

    return {
      status: 200,
      payload: {
        success: true,
        data: rows.map((row) => ({
          order_number: row.order_number,
          game_name: row.game_name,
          store_name: row.store_name,
          license_key: row.license_key,
          purchased_at: row.purchased_at
        }))
      }
    };
  } finally {
    connection.release();
  }
}

async function listAdminPayments(filters = {}) {
  const connection = await database.getConnection();

  try {
    let query = `SELECT p.*, o.order_number, u.name AS customer_name
                 FROM payments p
                 INNER JOIN orders o ON o.id = p.order_id
                 INNER JOIN users u ON u.id = o.user_id`;
    const params = [];
    const clauses = [];

    if (filters.status) {
      clauses.push('p.status = ?');
      params.push(filters.status);
    }

    if (filters.payment_method) {
      clauses.push('p.payment_method = ?');
      params.push(filters.payment_method);
    }

    if (filters.search) {
      clauses.push('(o.order_number LIKE ? OR u.name LIKE ? OR p.transaction_id LIKE ?)');
      const value = `%${String(filters.search).trim()}%`;
      params.push(value, value, value);
    }

    if (clauses.length) {
      query += ` WHERE ${clauses.join(' AND ')}`;
    }

    query += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    const limit = Number(filters.limit || 20);
    const page = Number(filters.page || 1);
    params.push(limit, (page - 1) * limit);

    const [rows] = await connection.execute(query, params);

    return {
      status: 200,
      payload: {
        success: true,
        data: {
          items: rows.map((row) => ({
            id: Number(row.id),
            order_id: Number(row.order_id),
            order_number: row.order_number,
            customer_name: row.customer_name,
            payment_method: row.payment_method,
            payment_channel: row.payment_channel,
            transaction_id: row.transaction_id,
            amount: Number(row.amount || 0),
            status: row.status,
            paid_at: row.paid_at,
            created_at: row.created_at
          })),
          page,
          limit,
          total: rows.length
        }
      }
    };
  } finally {
    connection.release();
  }
}

async function getAdminPaymentById(paymentId) {
  const connection = await database.getConnection();

  try {
    const [rows] = await connection.execute(
      `SELECT p.*, o.order_number, u.name AS customer_name, o.total_amount
       FROM payments p
       INNER JOIN orders o ON o.id = p.order_id
       INNER JOIN users u ON u.id = o.user_id
       WHERE p.id = ? LIMIT 1`,
      [paymentId]
    );

    if (!rows.length) {
      return { status: 404, payload: { success: false, message: 'Pembayaran tidak ditemukan.' } };
    }

    const row = rows[0];
    return {
      status: 200,
      payload: {
        success: true,
        data: {
          id: Number(row.id),
          order_number: row.order_number,
          customer_name: row.customer_name,
          amount: Number(row.amount || 0),
          payment_method: row.payment_method,
          payment_channel: row.payment_channel,
          transaction_id: row.transaction_id,
          status: row.status,
          paid_at: row.paid_at,
          created_at: row.created_at
        }
      }
    };
  } finally {
    connection.release();
  }
}

module.exports = {
  getOrderPaymentByOrderId,
  createPaymentForOrder,
  confirmPaymentSubmitted,
  processSuccessfulPayment,
  processFailedPayment,
  getOrderKeysForCustomer,
  getMyPurchasedKeys,
  listAdminPayments,
  getAdminPaymentById,
  ALLOWED_PAYMENT_METHODS
};
