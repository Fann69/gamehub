const database = require('../config/database');

function parsePositiveId(value) {
  const stringValue = String(value ?? '').trim();
  if (!/^\d+$/.test(stringValue)) return null;
  const parsed = Number(stringValue);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseQuantity(value) {
  const stringValue = String(value ?? '').trim();
  if (!/^\d+$/.test(stringValue)) return null;
  const parsed = Number(stringValue);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

function money(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function finalUnitPrice(price, discount) {
  return money(Number(price) * (1 - Number(discount) / 100));
}

function invalidGameMessage(game) {
  if (!game) return 'Game tidak ditemukan.';
  if (game.game_status !== 'ACTIVE' || game.tenant_status !== 'ACTIVE' || game.category_status !== 'ACTIVE') return 'Game tidak tersedia untuk dibeli saat ini.';
  return null;
}

async function ensureCart(connection, userId) {
  await connection.execute(
    `INSERT INTO carts (user_id) VALUES (?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [userId]
  );
  const [rows] = await connection.execute('SELECT id FROM carts WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0]?.id || null;
}

async function findCartItem(connection, itemId, userId) {
  const [rows] = await connection.execute(
    `SELECT ci.id, ci.cart_id, ci.game_id, ci.quantity, ci.price AS previous_cart_price
     FROM cart_items ci
     INNER JOIN carts c ON c.id = ci.cart_id
     WHERE ci.id = ? AND c.user_id = ?
     LIMIT 1`,
    [itemId, userId]
  );
  return rows[0] || null;
}

async function getCartRows(connection, userId) {
  const [rows] = await connection.execute(
    `SELECT c.id AS cart_id, ci.id, ci.game_id, ci.quantity,
            ci.price AS previous_cart_price,
            g.name AS game_name, g.image, g.price, g.discount, g.status AS game_status,
            t.id AS tenant_id, t.store_name, t.status AS tenant_status,
            cat.status AS category_status,
            (SELECT COUNT(*) FROM game_keys gk
             WHERE gk.game_id = g.id AND gk.status = 'AVAILABLE') AS stock_available
     FROM carts c
     INNER JOIN cart_items ci ON ci.cart_id = c.id
     INNER JOIN games g ON g.id = ci.game_id
     INNER JOIN tenants t ON t.id = g.tenant_id
     INNER JOIN categories cat ON cat.id = g.category_id
     WHERE c.user_id = ?
     ORDER BY t.store_name ASC, g.name ASC, ci.id ASC`,
    [userId]
  );
  return rows;
}

function normalizeCart(rows) {
  let totalItems = 0;
  let subtotal = 0;
  let discount = 0;
  const items = rows.map(row => {
    const quantity = Number(row.quantity);
    const unitPrice = money(row.price);
    const finalPrice = finalUnitPrice(row.price, row.discount);
    const itemNormalTotal = unitPrice * quantity;
    const itemSubtotal = finalPrice * quantity;
    const itemDiscount = itemNormalTotal - itemSubtotal;
    const stockAvailable = Number(row.stock_available || 0);
    const priceChanged = money(row.previous_cart_price) !== unitPrice;
    const unavailable = Boolean(invalidGameMessage(row));
    const stockInsufficient = stockAvailable < quantity;
    totalItems += quantity;
    subtotal += itemSubtotal;
    discount += itemDiscount;
    return {
      id: Number(row.id), game_id: Number(row.game_id), tenant_id: Number(row.tenant_id),
      store_name: row.store_name, game_name: row.game_name, image: row.image,
      quantity, unit_price: unitPrice, discount: Number(row.discount || 0),
      final_unit_price: finalPrice, subtotal: itemSubtotal,
      previous_cart_price: money(row.previous_cart_price), price_changed: priceChanged,
      stock_available: stockAvailable, unavailable, stock_insufficient: stockInsufficient
    };
  });
  return {
    cart_id: rows[0]?.cart_id ? Number(rows[0].cart_id) : null,
    items,
    summary: { total_items: totalItems, subtotal, discount, total: subtotal }
  };
}

async function getCart(req, res) {
  try {
    const rows = await getCartRows(database, req.user.userId);
    return res.json({ success: true, data: normalizeCart(rows) });
  } catch (error) {
    console.error('Get cart error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat keranjang.' });
  }
}

async function getCartCount(req, res) {
  try {
    const [rows] = await database.execute(
      `SELECT COALESCE(SUM(ci.quantity), 0) AS total_items
       FROM carts c INNER JOIN cart_items ci ON ci.cart_id = c.id
       WHERE c.user_id = ?`,
      [req.user.userId]
    );
    return res.json({ success: true, data: { total_items: Number(rows[0]?.total_items || 0) } });
  } catch (error) {
    console.error('Cart count error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menghitung isi keranjang.' });
  }
}

async function findActiveGame(connection, gameId) {
  const [rows] = await connection.execute(
    `SELECT g.id, g.price, g.discount, g.status AS game_status,
            t.status AS tenant_status, cat.status AS category_status,
            (SELECT COUNT(*) FROM game_keys gk
             WHERE gk.game_id = g.id AND gk.status = 'AVAILABLE') AS stock_available
     FROM games g
     INNER JOIN tenants t ON t.id = g.tenant_id
     INNER JOIN categories cat ON cat.id = g.category_id
     WHERE g.id = ? LIMIT 1`,
    [gameId]
  );
  return rows[0] || null;
}

async function addToCart(req, res) {
  const gameId = parsePositiveId(req.body.game_id);
  const quantity = parseQuantity(req.body.quantity);
  if (!gameId) return res.status(400).json({ success: false, message: 'Game tidak valid.' });
  if (!quantity) return res.status(400).json({ success: false, message: 'Quantity harus berupa bilangan bulat minimal 1.' });

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const game = await findActiveGame(connection, gameId);
    const gameError = invalidGameMessage(game);
    if (gameError) { await connection.rollback(); return res.status(400).json({ success: false, message: gameError }); }
    const available = Number(game.stock_available || 0);
    const cartId = await ensureCart(connection, req.user.userId);
    const [existingRows] = await connection.execute(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND game_id = ? LIMIT 1',
      [cartId, gameId]
    );
    const existingQuantity = Number(existingRows[0]?.quantity || 0);
    if (existingQuantity + quantity > available) {
      await connection.rollback();
      return res.status(409).json({ success: false, message: 'Stock game tidak mencukupi.' });
    }
    if (existingRows[0]) {
      await connection.execute('UPDATE cart_items SET quantity = ? WHERE id = ?', [existingQuantity + quantity, existingRows[0].id]);
    } else {
      await connection.execute(
        'INSERT INTO cart_items (cart_id, game_id, quantity, price) VALUES (?, ?, ?, ?)',
        [cartId, gameId, quantity, money(game.price)]
      );
    }
    await connection.commit();
    return res.status(201).json({ success: true, message: 'Game berhasil ditambahkan ke keranjang.' });
  } catch (error) {
    await connection.rollback();
    console.error('Add cart item error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menambahkan game ke keranjang.' });
  } finally { connection.release(); }
}

async function updateCartItem(req, res) {
  const itemId = parsePositiveId(req.params.id);
  const quantity = parseQuantity(req.body.quantity);
  if (!itemId) return res.status(400).json({ success: false, message: 'Item keranjang tidak valid.' });
  if (!quantity) return res.status(400).json({ success: false, message: 'Quantity harus berupa bilangan bulat minimal 1.' });
  const connection = await database.getConnection();
  try {
    const item = await findCartItem(connection, itemId, req.user.userId);
    if (!item) return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan.' });
    const game = await findActiveGame(connection, item.game_id);
    const gameError = invalidGameMessage(game);
    if (gameError) return res.status(409).json({ success: false, message: gameError });
    if (quantity > Number(game.stock_available || 0)) return res.status(409).json({ success: false, message: 'Stock game tidak mencukupi.' });
    const [result] = await connection.execute(
      `UPDATE cart_items ci INNER JOIN carts c ON c.id = ci.cart_id
       SET ci.quantity = ? WHERE ci.id = ? AND c.user_id = ?`,
      [quantity, itemId, req.user.userId]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan.' });
    return res.json({ success: true, message: 'Quantity keranjang berhasil diperbarui.' });
  } catch (error) { console.error('Update cart item error:', error.message); return res.status(500).json({ success: false, message: 'Gagal memperbarui keranjang.' }); }
  finally { connection.release(); }
}

async function removeCartItem(req, res) {
  const itemId = parsePositiveId(req.params.id);
  if (!itemId) return res.status(400).json({ success: false, message: 'Item keranjang tidak valid.' });
  try {
    const [result] = await database.execute(
      `DELETE ci FROM cart_items ci INNER JOIN carts c ON c.id = ci.cart_id
       WHERE ci.id = ? AND c.user_id = ?`,
      [itemId, req.user.userId]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan.' });
    return res.json({ success: true, message: 'Item berhasil dihapus dari keranjang.' });
  } catch (error) { console.error('Remove cart item error:', error.message); return res.status(500).json({ success: false, message: 'Gagal menghapus item keranjang.' }); }
}

async function clearCart(req, res) {
  try {
    await database.execute(
      `DELETE ci FROM cart_items ci INNER JOIN carts c ON c.id = ci.cart_id
       WHERE c.user_id = ?`,
      [req.user.userId]
    );
    return res.json({ success: true, message: 'Keranjang berhasil dikosongkan' });
  } catch (error) { console.error('Clear cart error:', error.message); return res.status(500).json({ success: false, message: 'Gagal mengosongkan keranjang.' }); }
}

module.exports = { getCart, getCartCount, addToCart, updateCartItem, removeCartItem, clearCart, normalizeCart };
