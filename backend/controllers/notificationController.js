const notificationService = require('../services/notificationService');

function parseId(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function listNotifications(req, res) {
  try {
    const unreadOnly = String(req.query.unread_only || '').toLowerCase() === 'true';
    const result = await notificationService.getNotifications(req.user.userId, { page: req.query.page, limit: req.query.limit, unreadOnly });
    return res.json({ success: true, data: result.rows.map((row) => ({ ...row, id: Number(row.id), reference_id: row.reference_id ? Number(row.reference_id) : null, is_read: Boolean(row.is_read) })), pagination: result.pagination });
  } catch (error) {
    console.error('List notifications error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat notifikasi.' });
  }
}

async function unreadCount(req, res) {
  try { return res.json({ success: true, data: { count: await notificationService.getUnreadCount(req.user.userId) } }); }
  catch (error) { return res.status(500).json({ success: false, message: 'Gagal menghitung notifikasi.' }); }
}

async function markRead(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'ID notifikasi tidak valid.' });
  try {
    if (!await notificationService.markAsRead(id, req.user.userId)) return res.status(404).json({ success: false, message: 'Notifikasi tidak ditemukan.' });
    return res.json({ success: true, message: 'Notifikasi ditandai sudah dibaca.' });
  } catch (error) { return res.status(500).json({ success: false, message: 'Gagal memperbarui notifikasi.' }); }
}

async function markAllRead(req, res) {
  try { return res.json({ success: true, message: 'Semua notifikasi ditandai sudah dibaca.', data: { updated: await notificationService.markAllAsRead(req.user.userId) } }); }
  catch (error) { return res.status(500).json({ success: false, message: 'Gagal menandai semua notifikasi.' }); }
}

async function deleteNotification(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'ID notifikasi tidak valid.' });
  try {
    if (!await notificationService.deleteNotification(id, req.user.userId)) return res.status(404).json({ success: false, message: 'Notifikasi tidak ditemukan.' });
    return res.json({ success: true, message: 'Notifikasi dihapus.' });
  } catch (error) { return res.status(500).json({ success: false, message: 'Gagal menghapus notifikasi.' }); }
}

async function listActivityLogs(req, res) {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;
  try {
    const [countRows] = await require('../config/database').execute('SELECT COUNT(*) AS total FROM activity_logs');
    const [rows] = await require('../config/database').execute(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.description,
              u.name AS user_name, u.role, DATE_FORMAT(al.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM activity_logs al LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC, al.id DESC LIMIT ? OFFSET ?`, [limit, offset]
    );
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map((row) => ({ ...row, id: Number(row.id), entity_id: row.entity_id ? Number(row.entity_id) : null })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { return res.status(500).json({ success: false, message: 'Gagal memuat riwayat aktivitas.' }); }
}

module.exports = { listNotifications, unreadCount, markRead, markAllRead, deleteNotification, listActivityLogs };
