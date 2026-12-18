const database = require('../config/database');

async function createNotification(connection, { userId, type, title, message, referenceType = null, referenceId = null }) {
  if (!userId || !type || !title || !message) return null;
  try {
    const [result] = await connection.execute(
      `INSERT INTO notifications (user_id, type, title, message, reference_type, reference_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [userId, type, title, message, referenceType, referenceId]
    );
    return Number(result.insertId);
  } catch (error) {
    console.error('Create notification error:', error.message);
    throw error;
  }
}

async function createActivityLog(connection, { userId = null, action, entityType = null, entityId = null, description }) {
  const [result] = await connection.execute(
    `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, description)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, action, entityType, entityId, description]
  );
  return Number(result.insertId);
}

async function activeUsersByRole(connection, role) {
  const [rows] = await connection.execute('SELECT id FROM users WHERE role = ? AND status = \'ACTIVE\'', [role]);
  return rows.map((row) => Number(row.id));
}

async function tenantAdminIds(connection, tenantIds) {
  const ids = [...new Set(tenantIds.map(Number).filter(Boolean))];
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await connection.execute(
    `SELECT DISTINCT tu.user_id FROM tenant_users tu
     INNER JOIN users u ON u.id = tu.user_id
     WHERE tu.tenant_id IN (${placeholders}) AND u.role = 'STORE_ADMIN' AND u.status = 'ACTIVE'`,
    ids
  );
  return rows.map((row) => Number(row.user_id));
}

async function createOrderNotification(connection, { orderId, userId, orderNumber, tenantIds = [], gameNames = [] }) {
  const names = gameNames.filter(Boolean).join(', ') || 'game pilihan';
  await createNotification(connection, { userId, type: 'ORDER_CREATED', title: 'Order berhasil dibuat', message: `Order ${orderNumber} berhasil dibuat dan menunggu pembayaran.`, referenceType: 'ORDER', referenceId: orderId });
  const adminMessage = `Toko kamu menerima pesanan baru untuk ${names}.`;
  for (const adminId of await tenantAdminIds(connection, tenantIds)) await createNotification(connection, { userId: adminId, type: 'ORDER_CREATED', title: 'Pesanan baru', message: adminMessage, referenceType: 'ORDER', referenceId: orderId });
  for (const adminId of await activeUsersByRole(connection, 'SUPERADMIN')) await createNotification(connection, { userId: adminId, type: 'SYSTEM', title: 'Aktivitas marketplace', message: `Pesanan ${orderNumber} berhasil dibuat.`, referenceType: 'ORDER', referenceId: orderId });
}

async function createPaymentSuccessNotification(connection, { orderId, userId, orderNumber, gameNames = [] }) {
  const names = gameNames.filter(Boolean).join(', ') || 'game yang kamu beli';
  await createNotification(connection, { userId, type: 'PAYMENT_SUCCESS', title: 'Pembayaran berhasil', message: `Pembayaran untuk order ${orderNumber} berhasil.`, referenceType: 'ORDER', referenceId: orderId });
  await createNotification(connection, { userId, type: 'GAME_KEY_AVAILABLE', title: 'Game Key tersedia', message: `Game key untuk ${names} pada order ${orderNumber} sudah tersedia di Game Saya.`, referenceType: 'ORDER', referenceId: orderId });
  await createNotification(connection, { userId, type: 'ORDER_COMPLETED', title: 'Order selesai', message: `Order ${orderNumber} selesai. Game yang kamu beli sudah tersedia.`, referenceType: 'ORDER', referenceId: orderId });
}

async function createPaymentFailedNotification(connection, { orderId, userId, orderNumber }) {
  return createNotification(connection, { userId, type: 'PAYMENT_FAILED', title: 'Pembayaran gagal', message: `Pembayaran order ${orderNumber} gagal. Silakan coba pembayaran kembali.`, referenceType: 'ORDER', referenceId: orderId });
}

async function createReviewNotification(connection, { reviewId, userId, gameId, gameName, approved }) {
  return createNotification(connection, { userId, type: approved ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED', title: approved ? 'Review disetujui' : 'Review ditolak', message: approved ? `Review kamu untuk ${gameName} telah disetujui dan ditampilkan.` : `Review kamu untuk ${gameName} tidak dapat ditampilkan.`, referenceType: 'GAME', referenceId: gameId });
}

async function createTopupOrderNotification(connection, { orderId, userId, orderNumber, tenantId, gameName, packageName }) {
  await createNotification(connection, {
    userId,
    type: 'TOPUP_ORDER_CREATED',
    title: 'Order Top Up dibuat',
    message: `Order top up ${orderNumber} (${gameName} - ${packageName}) berhasil dibuat dan menunggu pembayaran.`,
    referenceType: 'TOPUP_ORDER',
    referenceId: orderId
  });
  for (const adminId of await tenantAdminIds(connection, [tenantId])) {
    await createNotification(connection, {
      userId: adminId,
      type: 'TOPUP_ORDER_CREATED',
      title: 'Pesanan Top Up baru',
      message: `Toko kamu menerima pesanan top up ${orderNumber}: ${gameName} (${packageName}).`,
      referenceType: 'TOPUP_ORDER',
      referenceId: orderId
    });
  }
  for (const adminId of await activeUsersByRole(connection, 'SUPERADMIN')) {
    await createNotification(connection, {
      userId: adminId,
      type: 'SYSTEM',
      title: 'Aktivitas Top Up',
      message: `Order top up ${orderNumber} (${gameName}) telah dibuat.`,
      referenceType: 'TOPUP_ORDER',
      referenceId: orderId
    });
  }
}

async function createTopupResultNotification(connection, { orderId, userId, orderNumber, gameName, packageName, approved }) {
  return createNotification(connection, {
    userId,
    type: approved ? 'TOPUP_COMPLETED' : 'TOPUP_FAILED',
    title: approved ? 'Top Up selesai' : 'Top Up gagal',
    message: approved
      ? `Top Up ${gameName} (${packageName}) untuk order ${orderNumber} telah berhasil dikirim ke akun game kamu.`
      : `Pembayaran top up untuk order ${orderNumber} (${gameName}) ditolak atau gagal.`,
    referenceType: 'TOPUP_ORDER',
    referenceId: orderId
  });
}

async function getNotifications(userId, { page = 1, limit = 10, unreadOnly = false } = {}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 10));
  const offset = (safePage - 1) * safeLimit;
  const condition = unreadOnly ? ' AND is_read = 0' : '';
  const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?${condition}`, [userId]);
  const [rows] = await database.execute(
    `SELECT id, type, title, message, reference_type, reference_id, is_read,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
     FROM notifications WHERE user_id = ?${condition}
     ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [userId, safeLimit, offset]
  );
  const total = Number(countRows[0]?.total || 0);
  return { rows, pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) } };
}

async function getUnreadCount(userId) {
  const [rows] = await database.execute('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0', [userId]);
  return Number(rows[0]?.count || 0);
}

async function markAsRead(notificationId, userId) {
  const [result] = await database.execute('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [notificationId, userId]);
  return result.affectedRows > 0;
}

async function markAllAsRead(userId) {
  const [result] = await database.execute('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [userId]);
  return result.affectedRows;
}

async function deleteNotification(notificationId, userId) {
  const [result] = await database.execute('DELETE FROM notifications WHERE id = ? AND user_id = ?', [notificationId, userId]);
  return result.affectedRows > 0;
}

module.exports = { createNotification, createActivityLog, createOrderNotification, createPaymentSuccessNotification, createPaymentFailedNotification, createReviewNotification, createTopupOrderNotification, createTopupResultNotification, getNotifications, getUnreadCount, markAsRead, markAllAsRead, deleteNotification };