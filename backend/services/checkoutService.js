const database = require('../config/database');
const { reserveGameKeysForOrder } = require('./gameKeyService');
const { createOrderNotification, createActivityLog } = require('./notificationService');

function normalizeMoney(value) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function finalUnitPrice(gamePrice, discountPercent) {
  const base = normalizeMoney(gamePrice);
  const discount = normalizeMoney(discountPercent);
  return Math.round(base * (1 - discount / 100));
}

async function getCartRowsForCustomer(userId, connection = database) {
  const [rows] = await connection.execute(
    `SELECT ci.id AS cart_item_id,
            ci.game_id,
            ci.quantity,
            g.name AS game_name,
            g.price,
            g.discount,
            g.status AS game_status,
            g.tenant_id,
            t.store_name,
            t.status AS tenant_status,
            cat.status AS category_status,
            (SELECT COUNT(*)
             FROM game_keys gk
             WHERE gk.game_id = g.id AND gk.status = 'AVAILABLE') AS available_keys
     FROM carts c
     INNER JOIN cart_items ci ON ci.cart_id = c.id
     INNER JOIN games g ON g.id = ci.game_id
     INNER JOIN tenants t ON t.id = g.tenant_id
     INNER JOIN categories cat ON cat.id = g.category_id
     WHERE c.user_id = ?
     ORDER BY t.store_name ASC, g.name ASC`,
    [userId]
  );

  return rows;
}

function buildPreviewSummary(rows) {
  const items = rows.map((row) => {
    const quantity = Number(row.quantity || 0);
    const normalPrice = normalizeMoney(row.price);
    const finalPrice = finalUnitPrice(row.price, row.discount);
    const subtotal = finalPrice * quantity;
    const normalSubtotal = normalPrice * quantity;
    const discount = normalSubtotal - subtotal;
    const valid = row.game_status === 'ACTIVE' && row.tenant_status === 'ACTIVE' && row.category_status === 'ACTIVE' && quantity > 0 && Number(row.available_keys || 0) >= quantity;

    return {
      id: Number(row.cart_item_id),
      game_id: Number(row.game_id),
      tenant_id: Number(row.tenant_id),
      game_name: row.game_name,
      store_name: row.store_name,
      quantity,
      unit_price: normalPrice,
      discount: normalizeMoney(row.discount),
      final_unit_price: finalPrice,
      subtotal,
      discount_amount: discount,
      stock_available: Number(row.available_keys || 0),
      valid,
      warnings: []
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const discount = items.reduce((sum, item) => sum + item.discount_amount, 0);
  const total = subtotal;

  const warnings = [];
  items.forEach((item) => {
    if (item.unit_price !== item.final_unit_price) {
      warnings.push(`Harga ${item.game_name} berubah secara dinamis. Harga final saat checkout adalah ${item.final_unit_price}.`);
    }
    if (item.game_status !== 'ACTIVE' || item.tenant_status !== 'ACTIVE' || item.category_status !== 'ACTIVE') {
      warnings.push(`${item.game_name} tidak tersedia untuk dibeli saat ini.`);
    }
    if (Number(item.stock_available || 0) < item.quantity) {
      warnings.push(`Stock ${item.game_name} tidak mencukupi. Tersedia ${item.stock_available}.`);
    }
  });

  return {
    valid: items.length > 0 && items.every((item) => item.valid),
    items,
    summary: {
      subtotal,
      discount,
      total
    },
    warnings
  };
}

async function previewCheckout(userId) {
  const rows = await getCartRowsForCustomer(userId);
  if (!rows.length) {
    return {
      valid: false,
      items: [],
      summary: { subtotal: 0, discount: 0, total: 0 },
      warnings: ['Keranjang masih kosong.']
    };
  }

  return buildPreviewSummary(rows);
}

async function createCheckoutOrder(userId, metadata = {}) {
  const connection = await database.getConnection();

  try {
    await connection.beginTransaction();

    const cartRows = await getCartRowsForCustomer(userId, connection);
    if (!cartRows.length) {
      await connection.rollback();
      return {
        status: 400,
        payload: {
          success: false,
          message: 'Keranjang masih kosong.'
        }
      };
    }

    const preview = buildPreviewSummary(cartRows);
    if (!preview.valid) {
      await connection.rollback();
      return {
        status: 400,
        payload: {
          success: false,
          message: 'Checkout gagal karena item tidak valid atau stock tidak mencukupi.',
          data: { warnings: preview.warnings }
        }
      };
    }

    let totalAmount = 0;
    const orderItemsPayload = [];

    for (const row of cartRows) {
      const requiredQuantity = Number(row.quantity || 0);
      const finalPrice = finalUnitPrice(row.price, row.discount);
      const [gameRows] = await connection.execute(
        `SELECT g.id, g.name, g.tenant_id, g.price, g.discount, g.status AS game_status,
                t.status AS tenant_status, cat.status AS category_status
         FROM games g
         INNER JOIN tenants t ON t.id = g.tenant_id
         INNER JOIN categories cat ON cat.id = g.category_id
         WHERE g.id = ?
         LIMIT 1 FOR UPDATE`,
        [row.game_id]
      );

      const gameRow = gameRows[0];
      if (!gameRow || gameRow.game_status !== 'ACTIVE' || gameRow.tenant_status !== 'ACTIVE' || gameRow.category_status !== 'ACTIVE') {
        await connection.rollback();
        return {
          status: 400,
          payload: {
            success: false,
            message: `${row.game_name} tidak tersedia untuk dibeli saat ini.`
          }
        };
      }

      const [keyRows] = await connection.execute(
        `SELECT id
         FROM game_keys
         WHERE game_id = ? AND status = 'AVAILABLE'
         ORDER BY id
         LIMIT ? FOR UPDATE`,
        [row.game_id, requiredQuantity]
      );

      if (keyRows.length < requiredQuantity) {
        await connection.rollback();
        return {
          status: 409,
          payload: {
            success: false,
            message: `Stock ${row.game_name} tidak mencukupi.`
          }
        };
      }

      const reservedIds = [];
      for (const keyRow of keyRows.slice(0, requiredQuantity)) {
        const [updateResult] = await connection.execute(
          `UPDATE game_keys
           SET status = 'RESERVED'
           WHERE id = ? AND status = 'AVAILABLE'`,
          [keyRow.id]
        );

        if (!updateResult.affectedRows) {
          await connection.rollback();
          return {
            status: 409,
            payload: {
              success: false,
              message: `Game key ${row.game_name} tidak dapat di-reservasi.`
            }
          };
        }

        reservedIds.push(keyRow.id);
        totalAmount += finalPrice;
      }

      for (const keyId of reservedIds) {
        orderItemsPayload.push([
          Number(gameRow.tenant_id),
          Number(row.game_id),
          keyId,
          1,
          finalPrice,
          finalPrice
        ]);
      }
    }

    const [numberRows] = await connection.execute(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(order_number, '-', -1) AS UNSIGNED)), 0) + 1 AS next_number
       FROM orders
       WHERE order_number LIKE ?`,
      [`ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-%`]
    );

    const nextNumber = Number(numberRows[0]?.next_number || 1);
    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(nextNumber).padStart(6, '0')}`;

    const [orderResult] = await connection.execute(
      `INSERT INTO orders (order_number, user_id, total_amount, status, payment_status)
       VALUES (?, ?, ?, 'PENDING', 'UNPAID')`,
      [orderNumber, userId, totalAmount]
    );

    const orderId = Number(orderResult.insertId);

    if (orderItemsPayload.length) {
      const placeholders = orderItemsPayload.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
      const flattened = orderItemsPayload.flatMap(([tenantId, gameId, keyId, quantity, price, subtotal]) => [orderId, tenantId, gameId, keyId, quantity, price, subtotal]);
      await connection.execute(
        `INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal)
         VALUES ${placeholders}`,
        flattened
      );
    }

    await createOrderNotification(connection, {
      orderId,
      userId,
      orderNumber,
      tenantIds: cartRows.map((row) => row.tenant_id),
      gameNames: cartRows.map((row) => row.game_name)
    });
    await createActivityLog(connection, {
      userId,
      action: 'ORDER_CREATED',
      entityType: 'ORDER',
      entityId: orderId,
      description: `Membuat order ${orderNumber}`
    });

    await connection.execute(
      `DELETE ci
       FROM cart_items ci
       INNER JOIN carts c ON c.id = ci.cart_id
       WHERE c.user_id = ?`,
      [userId]
    );

    await connection.commit();

    return {
      status: 201,
      payload: {
        success: true,
        message: 'Order berhasil dibuat',
        data: {
          order_id: orderId,
          order_number: orderNumber,
          status: 'PENDING',
          payment_status: 'UNPAID',
          total_amount: totalAmount
        }
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Create checkout order error:', error.message);
    return {
      status: 500,
      payload: {
        success: false,
        message: 'Gagal membuat pesanan.'
      }
    };
  } finally {
    connection.release();
  }
}

module.exports = {
  previewCheckout,
  createCheckoutOrder,
  getCartRowsForCustomer,
  finalUnitPrice
};
