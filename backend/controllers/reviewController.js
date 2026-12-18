const database = require('../config/database');
const { createReviewNotification, createActivityLog } = require('../services/notificationService');

const MODERATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];
const PUBLIC_SORTS = {
  newest: 'r.created_at DESC',
  highest: 'r.rating DESC, r.created_at DESC',
  lowest: 'r.rating ASC, r.created_at DESC'
};

function parseId(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseRating(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : null;
}

function parseComment(value) {
  if (value == null) return null;
  const comment = String(value).trim();
  return comment ? comment : null;
}

function pagination(query, defaultLimit, maxLimit) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

function reviewData(row) {
  return {
    id: Number(row.id),
    reviewer_name: row.reviewer_name,
    game_id: Number(row.game_id),
    game_name: row.game_name,
    store_name: row.store_name,
    order_id: row.order_id ? Number(row.order_id) : undefined,
    rating: Number(row.rating),
    comment: row.comment,
    status: row.status,
    verified_purchase: Boolean(row.verified_purchase),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

const reviewFromTables = `
  FROM reviews r
  INNER JOIN users u ON u.id = r.user_id
  INNER JOIN games g ON g.id = r.game_id
  INNER JOIN tenants t ON t.id = g.tenant_id`;

function reviewFilters(query, options = {}) {
  const conditions = [];
  const params = [];
  const search = String(query.search || '').trim();
  if (search) {
    const value = `%${search}%`;
    conditions.push('(u.name LIKE ? OR g.name LIKE ? OR r.comment LIKE ?)');
    params.push(value, value, value);
  }
  const rating = query.rating === undefined || query.rating === '' ? null : parseRating(query.rating);
  if (query.rating !== undefined && query.rating !== '' && !rating) return { error: 'Rating filter tidak valid' };
  if (rating) { conditions.push('r.rating = ?'); params.push(rating); }
  if (query.status) {
    if (!MODERATION_STATUSES.includes(query.status)) return { error: 'Status review tidak valid' };
    conditions.push('r.status = ?'); params.push(query.status);
  }
  const gameId = query.game_id ? parseId(query.game_id) : null;
  if (query.game_id && !gameId) return { error: 'Game tidak valid' };
  if (gameId) { conditions.push('r.game_id = ?'); params.push(gameId); }
  if (options.tenantId) { conditions.push('g.tenant_id = ?'); params.push(options.tenantId); }
  return { conditions, params };
}

async function listPublicReviews(req, res) {
  const gameId = parseId(req.params.gameId);
  if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' });
  const { page, limit, offset } = pagination(req.query, 10, 50);
  const sort = PUBLIC_SORTS[req.query.sort] || PUBLIC_SORTS.newest;
  try {
    const [countRows] = await database.execute(
      `SELECT COUNT(*) AS total ${reviewFromTables} WHERE r.game_id = ? AND r.status = 'APPROVED'`,
      [gameId]
    );
    const [rows] = await database.execute(
      `SELECT r.id, u.name AS reviewer_name, r.game_id, g.name AS game_name,
              t.store_name, r.rating, r.comment, r.status,
              EXISTS (
                SELECT 1 FROM orders vo
                INNER JOIN order_items voi ON voi.order_id = vo.id
                INNER JOIN game_keys vgk ON vgk.id = voi.game_key_id
                WHERE vo.user_id = r.user_id AND voi.game_id = r.game_id
                  AND vo.payment_status = 'PAID' AND vgk.status = 'SOLD'
              ) AS verified_purchase,
              DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(r.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
       ${reviewFromTables}
       WHERE r.game_id = ? AND r.status = 'APPROVED'
       ORDER BY ${sort} LIMIT ? OFFSET ?`,
      [gameId, limit, offset]
    );
    return res.json({ success: true, data: rows.map(reviewData), pagination: { page, limit, total: Number(countRows[0]?.total || 0), totalPages: Math.ceil(Number(countRows[0]?.total || 0) / limit) } });
  } catch (error) {
    console.error('List public reviews error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil review game' });
  }
}

async function getRatingSummary(req, res) {
  const gameId = parseId(req.params.gameId);
  if (!gameId) return res.status(400).json({ success: false, message: 'ID game tidak valid' });
  try {
    const [rows] = await database.execute(
      `SELECT rating, COUNT(*) AS total FROM reviews WHERE game_id = ? AND status = 'APPROVED' GROUP BY rating`,
      [gameId]
    );
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let total = 0;
    let sum = 0;
    rows.forEach((row) => { const rating = Number(row.rating); const count = Number(row.total); distribution[rating] = count; total += count; sum += rating * count; });
    return res.json({ success: true, data: { average_rating: total ? Math.round((sum / total) * 10) / 10 : 0, total_reviews: total, rating_distribution: distribution } });
  } catch (error) {
    console.error('Rating summary error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil rating game' });
  }
}

async function findVerifiedPurchase(userId, gameId) {
  const [rows] = await database.execute(
    `SELECT o.id AS order_id FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     INNER JOIN game_keys gk ON gk.id = oi.game_key_id
     WHERE o.user_id = ? AND oi.game_id = ?
       AND o.payment_status = 'PAID' AND gk.status = 'SOLD'
     ORDER BY o.created_at DESC LIMIT 1`,
    [userId, gameId]
  );
  return rows[0] || null;
}

function validateReviewPayload(body) {
  const rating = parseRating(body.rating);
  if (!rating) return { error: 'Rating harus berupa bilangan bulat dari 1 sampai 5' };
  const comment = parseComment(body.comment);
  if (comment && comment.length > 1000) return { error: 'Komentar maksimal 1000 karakter' };
  return { rating, comment };
}

async function createReview(req, res) {
  const gameId = parseId(req.body?.game_id);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid' });
  const payload = validateReviewPayload(req.body || {});
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });
  try {
    const purchase = await findVerifiedPurchase(req.user.userId, gameId);
    if (!purchase) return res.status(403).json({ success: false, message: 'Anda harus membeli game ini terlebih dahulu.' });
    const [existing] = await database.execute('SELECT id FROM reviews WHERE user_id = ? AND game_id = ? LIMIT 1', [req.user.userId, gameId]);
    if (existing.length) return res.status(409).json({ success: false, message: 'Anda sudah memberikan review untuk game ini.' });
    const [result] = await database.execute(
      `INSERT INTO reviews (user_id, game_id, order_id, rating, comment, status) VALUES (?, ?, ?, ?, ?, 'PENDING')`,
      [req.user.userId, gameId, purchase.order_id, payload.rating, payload.comment]
    );
    return res.status(201).json({ success: true, message: 'Review berhasil dikirim dan menunggu moderasi.', data: { id: Number(result.insertId), status: 'PENDING' } });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Anda sudah memberikan review untuk game ini.' });
    console.error('Create review error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal membuat review' });
  }
}

async function listMyReviews(req, res) {
  try {
    const [rows] = await database.execute(
      `SELECT r.id, r.game_id, g.name AS game_name, t.store_name, r.order_id,
              r.rating, r.comment, r.status,
              TRUE AS verified_purchase,
              DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(r.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at,
              u.name AS reviewer_name
       ${reviewFromTables} WHERE r.user_id = ? ORDER BY r.created_at DESC`,
      [req.user.userId]
    );
    return res.json({ success: true, data: rows.map(reviewData) });
  } catch (error) {
    console.error('List my reviews error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil review Anda' });
  }
}

async function updateReview(req, res) {
  const reviewId = parseId(req.params.id);
  if (!reviewId) return res.status(400).json({ success: false, message: 'ID review tidak valid' });
  const payload = validateReviewPayload(req.body || {});
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });
  try {
    const [result] = await database.execute('UPDATE reviews SET rating = ?, comment = ?, status = \'PENDING\' WHERE id = ? AND user_id = ?', [payload.rating, payload.comment, reviewId, req.user.userId]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review tidak ditemukan atau bukan milik Anda' });
    return res.json({ success: true, message: 'Review berhasil diperbarui dan menunggu moderasi.' });
  } catch (error) {
    console.error('Update review error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui review' });
  }
}

async function deleteReview(req, res) {
  const reviewId = parseId(req.params.id);
  if (!reviewId) return res.status(400).json({ success: false, message: 'ID review tidak valid' });
  try {
    const [result] = await database.execute('DELETE FROM reviews WHERE id = ? AND user_id = ?', [reviewId, req.user.userId]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review tidak ditemukan atau bukan milik Anda' });
    return res.json({ success: true, message: 'Review berhasil dihapus' });
  } catch (error) {
    console.error('Delete review error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menghapus review' });
  }
}

async function listAdminReviews(req, res) { return listModeratedReviews(req, res); }

async function listStoreReviews(req, res) { return listModeratedReviews(req, res, req.tenantId); }

async function listModeratedReviews(req, res, tenantId = null) {
  const { page, limit, offset } = pagination(req.query, 20, 100);
  const filters = reviewFilters(req.query, { tenantId });
  if (filters.error) return res.status(400).json({ success: false, message: filters.error });
  const where = filters.conditions.length ? ` WHERE ${filters.conditions.join(' AND ')}` : '';
  try {
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total ${reviewFromTables}${where}`, filters.params);
    const [rows] = await database.execute(
      `SELECT r.id, u.name AS reviewer_name, r.game_id, g.name AS game_name,
              t.store_name, r.order_id, r.rating, r.comment, r.status,
              TRUE AS verified_purchase,
              DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(r.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
       ${reviewFromTables}${where}
       ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
      [...filters.params, limit, offset]
    );
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map(reviewData), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error('List moderated reviews error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil daftar review' });
  }
}

async function setModerationStatus(req, res, status) {
  const reviewId = parseId(req.params.id);
  if (!reviewId) return res.status(400).json({ success: false, message: 'ID review tidak valid' });
  try {
    const [reviewRows] = await database.execute(
      `SELECT r.user_id, r.game_id, g.name AS game_name
       FROM reviews r INNER JOIN games g ON g.id = r.game_id
       WHERE r.id = ? LIMIT 1`, [reviewId]
    );
    if (!reviewRows.length) return res.status(404).json({ success: false, message: 'Review tidak ditemukan' });
    const [result] = await database.execute('UPDATE reviews SET status = ? WHERE id = ?', [status, reviewId]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review tidak ditemukan' });
    if (status === 'APPROVED' || status === 'REJECTED') {
      await createReviewNotification(database, { reviewId, userId: reviewRows[0].user_id, gameId: reviewRows[0].game_id, gameName: reviewRows[0].game_name, approved: status === 'APPROVED' });
      await createActivityLog(database, { userId: req.user.userId, action: status === 'APPROVED' ? 'APPROVE_REVIEW' : 'REJECT_REVIEW', entityType: 'REVIEW', entityId: reviewId, description: `${status === 'APPROVED' ? 'Menyetujui' : 'Menolak'} review untuk ${reviewRows[0].game_name}` });
    }
    return res.json({ success: true, message: `Review berhasil diubah menjadi ${status}` });
  } catch (error) {
    console.error('Moderate review error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengubah status review' });
  }
}

async function approveReview(req, res) { return setModerationStatus(req, res, 'APPROVED'); }
async function rejectReview(req, res) { return setModerationStatus(req, res, 'REJECTED'); }

async function deleteAdminReview(req, res) {
  const reviewId = parseId(req.params.id);
  if (!reviewId) return res.status(400).json({ success: false, message: 'ID review tidak valid' });
  try {
    const [result] = await database.execute('DELETE FROM reviews WHERE id = ?', [reviewId]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review tidak ditemukan' });
    return res.json({ success: true, message: 'Review berhasil dihapus' });
  } catch (error) {
    console.error('Admin delete review error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menghapus review' });
  }
}

module.exports = { listPublicReviews, getRatingSummary, createReview, listMyReviews, updateReview, deleteReview, listAdminReviews, approveReview, rejectReview, deleteAdminReview, listStoreReviews };