const database = require('../config/database');

const SORTS = {
  newest: 'w.created_at DESC',
  oldest: 'w.created_at ASC',
  price_asc: 'g.price ASC',
  price_desc: 'g.price DESC',
  name_asc: 'g.name ASC'
};
const FILTERS = ['all', 'available', 'unavailable', 'owned', 'unowned'];

function parseId(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function pagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 12));
  return { page, limit, offset: (page - 1) * limit };
}

function wishlistData(row) {
  return {
    id: Number(row.id),
    game_id: Number(row.game_id),
    game_name: row.game_name,
    slug: row.slug,
    store_name: row.store_name,
    tenant_id: Number(row.tenant_id),
    category_name: row.category_name,
    price: Number(row.price || 0),
    discount: Number(row.discount || 0),
    image: row.image,
    game_status: row.game_status,
    tenant_status: row.tenant_status,
    average_rating: Number(row.average_rating || 0),
    total_reviews: Number(row.total_reviews || 0),
    owned: Boolean(row.owned),
    created_at: row.created_at
  };
}

const wishlistSelect = `
  SELECT w.id, w.game_id, g.name AS game_name, g.slug, g.tenant_id,
         t.store_name, t.status AS tenant_status, c.name AS category_name,
         g.price, g.discount, g.image, g.status AS game_status,
         (SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) FROM reviews r WHERE r.game_id = g.id AND r.status = 'APPROVED') AS average_rating,
         (SELECT COUNT(*) FROM reviews r WHERE r.game_id = g.id AND r.status = 'APPROVED') AS total_reviews,
         EXISTS (
           SELECT 1 FROM orders owned_o
           INNER JOIN order_items owned_oi ON owned_oi.order_id = owned_o.id
           LEFT JOIN game_keys owned_gk ON owned_gk.id = owned_oi.game_key_id
           WHERE owned_o.user_id = w.user_id AND owned_oi.game_id = w.game_id
             AND owned_o.payment_status = 'PAID'
             AND (owned_oi.game_key_id IS NULL OR owned_gk.status = 'SOLD')
         ) AS owned,
         DATE_FORMAT(w.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
  FROM wishlists w
  INNER JOIN games g ON g.id = w.game_id
  INNER JOIN tenants t ON t.id = g.tenant_id
  INNER JOIN categories c ON c.id = g.category_id`;

function filterQuery(query) {
  const conditions = [];
  const params = [];
  const search = String(query.search || '').trim();
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(g.name LIKE ? OR g.developer LIKE ? OR g.publisher LIKE ? OR t.store_name LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }
  const filter = query.filter || 'all';
  if (!FILTERS.includes(filter)) return { error: 'Filter wishlist tidak valid' };
  if (filter === 'available') conditions.push("g.status = 'ACTIVE' AND t.status = 'ACTIVE'");
  if (filter === 'unavailable') conditions.push("(g.status <> 'ACTIVE' OR t.status <> 'ACTIVE')");
  if (filter === 'owned') conditions.push(`EXISTS (SELECT 1 FROM orders fo INNER JOIN order_items foi ON foi.order_id = fo.id LEFT JOIN game_keys fgk ON fgk.id = foi.game_key_id WHERE fo.user_id = w.user_id AND foi.game_id = w.game_id AND fo.payment_status = 'PAID' AND (foi.game_key_id IS NULL OR fgk.status = 'SOLD'))`);
  if (filter === 'unowned') conditions.push(`NOT EXISTS (SELECT 1 FROM orders fo INNER JOIN order_items foi ON foi.order_id = fo.id LEFT JOIN game_keys fgk ON fgk.id = foi.game_key_id WHERE fo.user_id = w.user_id AND foi.game_id = w.game_id AND fo.payment_status = 'PAID' AND (foi.game_key_id IS NULL OR fgk.status = 'SOLD'))`);
  return { conditions, params };
}

async function listWishlist(req, res) {
  const { page, limit, offset } = pagination(req.query);
  const filters = filterQuery(req.query);
  if (filters.error) return res.status(400).json({ success: false, message: filters.error });
  const where = ` WHERE ${[...filters.conditions, 'w.user_id = ?'].join(' AND ')}`;
  const sort = SORTS[req.query.sort] || SORTS.newest;
  try {
    const params = [...filters.params, req.user.userId];
    const [countRows] = await database.execute(`SELECT COUNT(*) AS total FROM wishlists w INNER JOIN games g ON g.id = w.game_id INNER JOIN tenants t ON t.id = g.tenant_id INNER JOIN categories c ON c.id = g.category_id${where}`, params);
    const [rows] = await database.execute(`${wishlistSelect}${where} ORDER BY ${sort} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const total = Number(countRows[0]?.total || 0);
    return res.json({ success: true, data: rows.map(wishlistData), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error('List wishlist error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat wishlist.' });
  }
}

async function getWishlistCount(req, res) {
  try {
    const [rows] = await database.execute('SELECT COUNT(*) AS count FROM wishlists WHERE user_id = ?', [req.user.userId]);
    return res.json({ success: true, data: { count: Number(rows[0]?.count || 0) } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Gagal menghitung wishlist.' });
  }
}

async function checkWishlist(req, res) {
  const gameId = parseId(req.params.gameId);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid.' });
  try {
    const [rows] = await database.execute('SELECT 1 FROM wishlists WHERE user_id = ? AND game_id = ? LIMIT 1', [req.user.userId, gameId]);
    return res.json({ success: true, data: { game_id: gameId, is_wishlisted: rows.length > 0 } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Gagal memeriksa wishlist.' });
  }
}

async function addWishlist(req, res) {
  const gameId = parseId(req.body?.game_id);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid.' });
  try {
    const [games] = await database.execute('SELECT id FROM games WHERE id = ? LIMIT 1', [gameId]);
    if (!games.length) return res.status(404).json({ success: false, message: 'Game tidak ditemukan.' });
    await database.execute('INSERT INTO wishlists (user_id, game_id) VALUES (?, ?)', [req.user.userId, gameId]);
    return res.status(201).json({ success: true, message: 'Game ditambahkan ke wishlist.', data: { game_id: gameId, is_wishlisted: true } });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Game sudah ada di wishlist.' });
    return res.status(500).json({ success: false, message: 'Gagal menambahkan game ke wishlist.' });
  }
}

async function removeWishlist(req, res) {
  const gameId = parseId(req.params.gameId);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid.' });
  try {
    const [result] = await database.execute('DELETE FROM wishlists WHERE user_id = ? AND game_id = ?', [req.user.userId, gameId]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Game tidak ada di wishlist.' });
    return res.json({ success: true, message: 'Game dihapus dari wishlist.', data: { game_id: gameId, is_wishlisted: false } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Gagal menghapus game dari wishlist.' });
  }
}

module.exports = { listWishlist, getWishlistCount, checkWishlist, addWishlist, removeWishlist };