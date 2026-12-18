const database = require('../config/database');
const {
  createActivityLog,
  createTopupOrderNotification,
  createTopupResultNotification
} = require('./notificationService');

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
const VALID_PACKAGE_STATUSES = new Set(['ACTIVE', 'INACTIVE']);

function normalizeMoney(value) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

function finalPriceOf(price, discount) {
  const base = Number(price || 0);
  const disc = Number(discount || 0);
  return Math.max(0, Math.round(base * (1 - disc / 100)));
}

function text(value) {
  return String(value ?? '').trim();
}

function positiveId(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function mapTopupGame(row) {
  return {
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    publisher: row.publisher,
    currency_name: row.currency_name,
    image: row.image || null,
    user_id_label: row.user_id_label,
    requires_server: Boolean(row.requires_server),
    server_label: row.server_label || null,
    server_options: row.server_options ? String(row.server_options).split(',').map((s) => s.trim()).filter(Boolean) : [],
    instructions: row.instructions || null,
    status: row.status,
    package_count: row.package_count !== undefined ? Number(row.package_count || 0) : undefined,
    min_price: row.min_price !== undefined && row.min_price !== null ? Number(row.min_price) : null,
    max_discount: row.max_discount !== undefined && row.max_discount !== null ? Number(row.max_discount) : 0
  };
}

function mapTopupPackage(row) {
  const price = Number(row.price || 0);
  const discount = Number(row.discount || 0);
  return {
    id: Number(row.id),
    tenant_id: Number(row.tenant_id),
    store_name: row.store_name || null,
    topup_game_id: Number(row.topup_game_id),
    game_name: row.game_name || null,
    game_slug: row.game_slug || null,
    currency_name: row.currency_name || null,
    package_name: row.package_name,
    nominal_amount: Number(row.nominal_amount || 0),
    price,
    discount,
    final_price: finalPriceOf(price, discount),
    process_time: row.process_time,
    status: row.status,
    bank_name: row.bank_name || null,
    bank_account: row.bank_account || null,
    bank_account_name: row.bank_account_name || null,
    ewallet_name: row.ewallet_name || null,
    ewallet_account: row.ewallet_account || null,
    qris_image: row.qris_image || null
  };
}

function mapTopupOrder(row) {
  return {
    id: Number(row.id),
    order_number: row.order_number,
    user_id: Number(row.user_id),
    customer_name: row.customer_name || null,
    customer_email: row.customer_email || null,
    tenant_id: Number(row.tenant_id),
    store_name: row.store_name || null,
    topup_game_id: Number(row.topup_game_id),
    game_name: row.game_name || null,
    game_slug: row.game_slug || null,
    currency_name: row.currency_name || null,
    topup_package_id: Number(row.topup_package_id),
    package_name: row.package_name_snapshot,
    game_user_id: row.game_user_id,
    server_id: row.server_id || null,
    nickname_note: row.nickname_note || null,
    amount: Number(row.amount || 0),
    payment_method: row.payment_method,
    payment_channel: row.payment_channel,
    transaction_id: row.transaction_id,
    customer_confirmed_at: row.customer_confirmed_at || null,
    paid_at: row.paid_at || null,
    completed_at: row.completed_at || null,
    delivery_ref: row.delivery_ref || null,
    status: row.status,
    payment_status: row.payment_status,
    created_at: row.created_at,
    payment_account: row.bank_name !== undefined ? {
      store_name: row.store_name,
      bank_name: row.bank_name || null,
      bank_account: row.bank_account || null,
      bank_account_name: row.bank_account_name || null,
      ewallet_name: row.ewallet_name || null,
      ewallet_account: row.ewallet_account || null,
      qris_image: row.qris_image || null
    } : undefined
  };
}

async function listPublicTopupGames(filters = {}) {
  const conditions = ["tg.status = 'ACTIVE'"];
  const params = [];
  const search = text(filters.search);
  const tenantId = positiveId(filters.tenant_id);

  if (search) {
    const like = `%${search}%`;
    conditions.push('(tg.name LIKE ? OR tg.publisher LIKE ? OR tg.currency_name LIKE ?)');
    params.push(like, like, like);
  }

  const tenantFilterSql = tenantId ? ' AND tp.tenant_id = ?' : '';
  const havingSql = tenantId ? ' HAVING package_count > 0' : '';
  const queryParams = tenantId ? [tenantId, ...params] : params;

  const [rows] = await database.execute(
    `SELECT tg.*,
            COUNT(tp.id) AS package_count,
            MIN(ROUND(tp.price * (1 - tp.discount / 100))) AS min_price,
            COALESCE(MAX(tp.discount), 0) AS max_discount
     FROM topup_games tg
     LEFT JOIN topup_packages tp ON tp.topup_game_id = tg.id
       AND tp.status = 'ACTIVE'${tenantFilterSql}
       AND EXISTS (SELECT 1 FROM tenants t WHERE t.id = tp.tenant_id AND t.status = 'ACTIVE')
     WHERE ${conditions.join(' AND ')}
     GROUP BY tg.id${havingSql}
     ORDER BY tg.id ASC`,
    queryParams
  );

  return {
    status: 200,
    payload: {
      success: true,
      data: rows.map(mapTopupGame)
    }
  };
}

async function getPublicTopupGameDetail(idOrSlug, tenantFilter = null) {
  const raw = text(idOrSlug);
  if (!raw) {
    return { status: 400, payload: { success: false, message: 'Game top up tidak valid.' } };
  }

  const numericId = positiveId(raw);
  const whereField = numericId && String(numericId) === raw ? 'tg.id = ?' : 'tg.slug = ?';
  const [gameRows] = await database.execute(
    `SELECT tg.* FROM topup_games tg WHERE ${whereField} AND tg.status = 'ACTIVE' LIMIT 1`,
    [numericId && String(numericId) === raw ? numericId : raw]
  );

  if (!gameRows.length) {
    return { status: 404, payload: { success: false, message: 'Game top up tidak ditemukan.' } };
  }

  const game = mapTopupGame(gameRows[0]);
  const pkgConditions = ['tp.topup_game_id = ?', "tp.status = 'ACTIVE'", "t.status = 'ACTIVE'"];
  const pkgParams = [game.id];
  const tenantId = positiveId(tenantFilter);
  if (tenantId) {
    pkgConditions.push('tp.tenant_id = ?');
    pkgParams.push(tenantId);
  }

  const [pkgRows] = await database.execute(
    `SELECT tp.*, t.store_name, t.bank_name, t.bank_account, t.bank_account_name,
            t.ewallet_name, t.ewallet_account, t.qris_image
     FROM topup_packages tp
     INNER JOIN tenants t ON t.id = tp.tenant_id
     WHERE ${pkgConditions.join(' AND ')}
     ORDER BY ROUND(tp.price * (1 - tp.discount / 100)) ASC, tp.nominal_amount ASC`,
    pkgParams
  );

  return {
    status: 200,
    payload: {
      success: true,
      data: {
        game,
        packages: pkgRows.map(mapTopupPackage)
      }
    }
  };
}

async function generateTopupOrderCode(connection, prefix, column) {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const pattern = `${prefix}-${today}-%`;
  const [rows] = await connection.execute(
    `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(${column}, '-', -1) AS UNSIGNED)), 0) + 1 AS next_number
     FROM topup_orders
     WHERE ${column} LIKE ?`,
    [pattern]
  );
  const nextNumber = Number(rows[0]?.next_number || 1);
  return `${prefix}-${today}-${String(nextNumber).padStart(6, '0')}`;
}

async function createTopupOrder(userId, payload = {}) {
  const packageId = positiveId(payload.package_id || payload.topup_package_id);
  const gameUserId = text(payload.game_user_id);
  const serverId = text(payload.server_id);
  const nicknameNote = text(payload.nickname_note) || null;
  const paymentMethod = text(payload.payment_method).toUpperCase();
  const rawChannel = payload.payment_channel === undefined || payload.payment_channel === null
    ? ''
    : text(payload.payment_channel);

  if (!packageId) {
    return { status: 400, payload: { success: false, message: 'Paket nominal top up tidak valid.' } };
  }
  if (!gameUserId || gameUserId.length > 120) {
    return { status: 400, payload: { success: false, message: 'User ID / Player ID game wajib diisi (maks. 120 karakter).' } };
  }
  if (serverId.length > 120) {
    return { status: 400, payload: { success: false, message: 'Server / Zone ID maksimal 120 karakter.' } };
  }
  if (nicknameNote && nicknameNote.length > 120) {
    return { status: 400, payload: { success: false, message: 'Catatan nickname maksimal 120 karakter.' } };
  }
  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
    return { status: 400, payload: { success: false, message: 'Metode pembayaran tidak valid.' } };
  }
  const paymentChannel = rawChannel || DEFAULT_PAYMENT_CHANNELS[paymentMethod] || '';
  if (!PAYMENT_CHANNELS[paymentMethod].has(paymentChannel)) {
    return { status: 400, payload: { success: false, message: 'Channel pembayaran tidak valid.' } };
  }

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();

    const [pkgRows] = await connection.execute(
      `SELECT tp.*,
              t.store_name, t.status AS tenant_status,
              tg.name AS game_name, tg.requires_server, tg.server_label, tg.server_options, tg.status AS game_status
       FROM topup_packages tp
       INNER JOIN tenants t ON t.id = tp.tenant_id
       INNER JOIN topup_games tg ON tg.id = tp.topup_game_id
       WHERE tp.id = ?
       LIMIT 1 FOR UPDATE`,
      [packageId]
    );

    const pkg = pkgRows[0];
    if (!pkg || pkg.status !== 'ACTIVE' || pkg.tenant_status !== 'ACTIVE' || pkg.game_status !== 'ACTIVE') {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: 'Paket top up tidak tersedia atau sudah nonaktif.' } };
    }

    if (pkg.requires_server && !serverId) {
      await connection.rollback();
      return { status: 400, payload: { success: false, message: `${pkg.server_label || 'Server / Zone ID'} wajib diisi untuk ${pkg.game_name}.` } };
    }

    if (pkg.server_options && serverId) {
      const allowedServers = String(pkg.server_options).split(',').map((s) => s.trim()).filter(Boolean);
      if (allowedServers.length && !allowedServers.includes(serverId)) {
        await connection.rollback();
        return { status: 400, payload: { success: false, message: `Pilihan ${pkg.server_label || 'Server'} tidak valid.` } };
      }
    }

    const amount = finalPriceOf(pkg.price, pkg.discount);
    const orderNumber = await generateTopupOrderCode(connection, 'TOP', 'order_number');
    const transactionId = await generateTopupOrderCode(connection, 'TPAY', 'transaction_id');

    const [insertResult] = await connection.execute(
      `INSERT INTO topup_orders
       (order_number, user_id, tenant_id, topup_game_id, topup_package_id, package_name_snapshot,
        game_user_id, server_id, nickname_note, amount, payment_method, payment_channel, transaction_id, status, payment_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'UNPAID')`,
      [
        orderNumber,
        userId,
        Number(pkg.tenant_id),
        Number(pkg.topup_game_id),
        Number(pkg.id),
        pkg.package_name,
        gameUserId,
        serverId || null,
        nicknameNote,
        amount,
        paymentMethod,
        paymentChannel,
        transactionId
      ]
    );

    const orderId = Number(insertResult.insertId);
    await createTopupOrderNotification(connection, {
      orderId,
      userId,
      orderNumber,
      tenantId: Number(pkg.tenant_id),
      gameName: pkg.game_name,
      packageName: pkg.package_name
    });
    await createActivityLog(connection, {
      userId,
      action: 'TOPUP_CREATED',
      entityType: 'TOPUP_ORDER',
      entityId: orderId,
      description: `Membuat order top up ${orderNumber} (${pkg.game_name} - ${pkg.package_name})`
    });

    await connection.commit();

    const [createdRows] = await connection.execute(
      `SELECT to_ord.*, t.store_name, t.bank_name, t.bank_account, t.bank_account_name,
              t.ewallet_name, t.ewallet_account, t.qris_image,
              tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
              DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM topup_orders to_ord
       INNER JOIN tenants t ON t.id = to_ord.tenant_id
       INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
       WHERE to_ord.id = ? LIMIT 1`,
      [orderId]
    );

    return {
      status: 201,
      payload: {
        success: true,
        message: 'Order top up berhasil dibuat. Silakan lakukan pembayaran.',
        data: mapTopupOrder(createdRows[0])
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Create topup order error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal membuat order top up.' } };
  } finally {
    connection.release();
  }
}

async function listCustomerTopupOrders(userId) {
  const [rows] = await database.execute(
    `SELECT to_ord.*, t.store_name, t.bank_name, t.bank_account, t.bank_account_name,
            t.ewallet_name, t.ewallet_account, t.qris_image,
            tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
            DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(to_ord.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at,
            DATE_FORMAT(to_ord.completed_at, '%Y-%m-%d %H:%i:%s') AS completed_at
     FROM topup_orders to_ord
     INNER JOIN tenants t ON t.id = to_ord.tenant_id
     INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
     WHERE to_ord.user_id = ?
     ORDER BY to_ord.created_at DESC, to_ord.id DESC`,
    [userId]
  );

  return { status: 200, payload: { success: true, data: rows.map(mapTopupOrder) } };
}

async function getCustomerTopupOrderById(orderId, userId) {
  const [rows] = await database.execute(
    `SELECT to_ord.*, t.store_name, t.bank_name, t.bank_account, t.bank_account_name,
            t.ewallet_name, t.ewallet_account, t.qris_image,
            tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
            DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(to_ord.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at,
            DATE_FORMAT(to_ord.completed_at, '%Y-%m-%d %H:%i:%s') AS completed_at
     FROM topup_orders to_ord
     INNER JOIN tenants t ON t.id = to_ord.tenant_id
     INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
     WHERE to_ord.id = ? AND to_ord.user_id = ?
     LIMIT 1`,
    [orderId, userId]
  );

  if (!rows.length) {
    return { status: 404, payload: { success: false, message: 'Order top up tidak ditemukan.' } };
  }
  return { status: 200, payload: { success: true, data: mapTopupOrder(rows[0]) } };
}

async function confirmTopupPaymentSubmitted(orderId, userId) {
  const [result] = await database.execute(
    `UPDATE topup_orders
     SET customer_confirmed_at = COALESCE(customer_confirmed_at, NOW())
     WHERE id = ? AND user_id = ? AND payment_status = 'UNPAID' AND status IN ('PENDING', 'PROCESSING')`,
    [orderId, userId]
  );
  if (!result.affectedRows) {
    return { status: 404, payload: { success: false, message: 'Order top up tidak ditemukan atau sudah diproses.' } };
  }
  return { status: 200, payload: { success: true, message: 'Konfirmasi pembayaran top up diterima. Menunggu verifikasi admin toko.' } };
}

async function listStoreTopupPackages(tenantId) {
  const [rows] = await database.execute(
    `SELECT tp.*, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name, t.store_name
     FROM topup_packages tp
     INNER JOIN topup_games tg ON tg.id = tp.topup_game_id
     INNER JOIN tenants t ON t.id = tp.tenant_id
     WHERE tp.tenant_id = ?
     ORDER BY tg.name ASC, ROUND(tp.price * (1 - tp.discount / 100)) ASC`,
    [tenantId]
  );
  return { status: 200, payload: { success: true, data: rows.map(mapTopupPackage) } };
}

function validatePackagePayload(payload = {}) {
  const topupGameId = positiveId(payload.topup_game_id);
  const packageName = text(payload.package_name);
  const nominalAmount = positiveId(payload.nominal_amount);
  const price = Number(payload.price);
  const discount = payload.discount === undefined || payload.discount === '' ? 0 : Number(payload.discount);
  const processTime = text(payload.process_time) || 'Instan (1-5 Menit)';
  const status = text(payload.status).toUpperCase() || 'ACTIVE';

  if (!topupGameId) return { error: 'Game top up tidak valid.' };
  if (!packageName || packageName.length > 150) return { error: 'Nama paket wajib diisi (maks. 150 karakter).' };
  if (!nominalAmount) return { error: 'Nominal top up harus bilangan bulat minimal 1.' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Harga paket tidak valid.' };
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) return { error: 'Diskon harus antara 0 sampai 100.' };
  if (processTime.length > 60) return { error: 'Estimasi proses maksimal 60 karakter.' };
  if (!VALID_PACKAGE_STATUSES.has(status)) return { error: 'Status paket harus ACTIVE atau INACTIVE.' };

  return { topupGameId, packageName, nominalAmount, price: normalizeMoney(price), discount, processTime, status };
}

async function createStoreTopupPackage(tenantId, payload = {}) {
  const parsed = validatePackagePayload(payload);
  if (parsed.error) return { status: 400, payload: { success: false, message: parsed.error } };

  const [gameRows] = await database.execute("SELECT id FROM topup_games WHERE id = ? AND status = 'ACTIVE' LIMIT 1", [parsed.topupGameId]);
  if (!gameRows.length) {
    return { status: 404, payload: { success: false, message: 'Game top up tidak ditemukan atau nonaktif.' } };
  }

  const [result] = await database.execute(
    `INSERT INTO topup_packages (tenant_id, topup_game_id, package_name, nominal_amount, price, discount, process_time, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenantId, parsed.topupGameId, parsed.packageName, parsed.nominalAmount, parsed.price, parsed.discount, parsed.processTime, parsed.status]
  );

  const [rows] = await database.execute(
    `SELECT tp.*, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name, t.store_name
     FROM topup_packages tp
     INNER JOIN topup_games tg ON tg.id = tp.topup_game_id
     INNER JOIN tenants t ON t.id = tp.tenant_id
     WHERE tp.id = ? AND tp.tenant_id = ? LIMIT 1`,
    [result.insertId, tenantId]
  );
  return { status: 201, payload: { success: true, message: 'Paket top up berhasil dibuat.', data: mapTopupPackage(rows[0]) } };
}

async function updateStoreTopupPackage(tenantId, packageId, payload = {}) {
  const [existingRows] = await database.execute('SELECT * FROM topup_packages WHERE id = ? AND tenant_id = ? LIMIT 1', [packageId, tenantId]);
  if (!existingRows.length) {
    return { status: 404, payload: { success: false, message: 'Paket top up tidak ditemukan di toko Anda.' } };
  }

  const merged = {
    topup_game_id: payload.topup_game_id ?? existingRows[0].topup_game_id,
    package_name: payload.package_name ?? existingRows[0].package_name,
    nominal_amount: payload.nominal_amount ?? existingRows[0].nominal_amount,
    price: payload.price ?? existingRows[0].price,
    discount: payload.discount ?? existingRows[0].discount,
    process_time: payload.process_time ?? existingRows[0].process_time,
    status: payload.status ?? existingRows[0].status
  };

  const parsed = validatePackagePayload(merged);
  if (parsed.error) return { status: 400, payload: { success: false, message: parsed.error } };

  const [gameRows] = await database.execute("SELECT id FROM topup_games WHERE id = ? AND status = 'ACTIVE' LIMIT 1", [parsed.topupGameId]);
  if (!gameRows.length) {
    return { status: 404, payload: { success: false, message: 'Game top up tidak ditemukan atau nonaktif.' } };
  }

  await database.execute(
    `UPDATE topup_packages
     SET topup_game_id = ?, package_name = ?, nominal_amount = ?, price = ?, discount = ?, process_time = ?, status = ?
     WHERE id = ? AND tenant_id = ?`,
    [parsed.topupGameId, parsed.packageName, parsed.nominalAmount, parsed.price, parsed.discount, parsed.processTime, parsed.status, packageId, tenantId]
  );

  const [rows] = await database.execute(
    `SELECT tp.*, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name, t.store_name
     FROM topup_packages tp
     INNER JOIN topup_games tg ON tg.id = tp.topup_game_id
     INNER JOIN tenants t ON t.id = tp.tenant_id
     WHERE tp.id = ? AND tp.tenant_id = ? LIMIT 1`,
    [packageId, tenantId]
  );
  return { status: 200, payload: { success: true, message: 'Paket top up berhasil diperbarui.', data: mapTopupPackage(rows[0]) } };
}

async function deleteStoreTopupPackage(tenantId, packageId) {
  const [existingRows] = await database.execute('SELECT id FROM topup_packages WHERE id = ? AND tenant_id = ? LIMIT 1', [packageId, tenantId]);
  if (!existingRows.length) {
    return { status: 404, payload: { success: false, message: 'Paket top up tidak ditemukan di toko Anda.' } };
  }

  const [orderRefs] = await database.execute('SELECT id FROM topup_orders WHERE topup_package_id = ? LIMIT 1', [packageId]);
  if (orderRefs.length) {
    await database.execute("UPDATE topup_packages SET status = 'INACTIVE' WHERE id = ? AND tenant_id = ?", [packageId, tenantId]);
    return { status: 200, payload: { success: true, message: 'Paket memiliki riwayat transaksi sehingga dinonaktifkan.' } };
  }

  await database.execute('DELETE FROM topup_packages WHERE id = ? AND tenant_id = ?', [packageId, tenantId]);
  return { status: 200, payload: { success: true, message: 'Paket top up berhasil dihapus.' } };
}

async function listStoreTopupOrders(tenantId) {
  const [rows] = await database.execute(
    `SELECT to_ord.*, u.name AS customer_name, u.email AS customer_email,
            t.store_name, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
            DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(to_ord.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at,
            DATE_FORMAT(to_ord.completed_at, '%Y-%m-%d %H:%i:%s') AS completed_at
     FROM topup_orders to_ord
     INNER JOIN users u ON u.id = to_ord.user_id
     INNER JOIN tenants t ON t.id = to_ord.tenant_id
     INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
     WHERE to_ord.tenant_id = ?
     ORDER BY to_ord.created_at DESC, to_ord.id DESC`,
    [tenantId]
  );

  return { status: 200, payload: { success: true, data: rows.map(mapTopupOrder) } };
}

async function getStoreTopupOrderById(tenantId, orderId) {
  const [rows] = await database.execute(
    `SELECT to_ord.*, u.name AS customer_name, u.email AS customer_email,
            t.store_name, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
            DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(to_ord.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at,
            DATE_FORMAT(to_ord.completed_at, '%Y-%m-%d %H:%i:%s') AS completed_at
     FROM topup_orders to_ord
     INNER JOIN users u ON u.id = to_ord.user_id
     INNER JOIN tenants t ON t.id = to_ord.tenant_id
     INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
     WHERE to_ord.id = ? AND to_ord.tenant_id = ?
     LIMIT 1`,
    [orderId, tenantId]
  );

  if (!rows.length) {
    return { status: 404, payload: { success: false, message: 'Order top up tidak ditemukan untuk toko Anda.' } };
  }
  return { status: 200, payload: { success: true, data: mapTopupOrder(rows[0]) } };
}

async function processStoreTopupDecision(tenantId, orderId, decision, adminUserId, deliveryRefInput = '') {
  if (decision !== 'approve' && decision !== 'reject') {
    return { status: 400, payload: { success: false, message: 'Keputusan top up tidak valid.' } };
  }

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT to_ord.*, tg.name AS game_name
       FROM topup_orders to_ord
       INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
       WHERE to_ord.id = ? AND to_ord.tenant_id = ?
       LIMIT 1 FOR UPDATE`,
      [orderId, tenantId]
    );

    const order = rows[0];
    if (!order) {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: 'Order top up tidak ditemukan untuk toko Anda.' } };
    }

    if (order.payment_status !== 'UNPAID' || (order.status !== 'PENDING' && order.status !== 'PROCESSING')) {
      await connection.rollback();
      return { status: 409, payload: { success: false, message: 'Order top up ini sudah diproses sebelumnya.' } };
    }

    const approved = decision === 'approve';
    const deliveryRef = approved
      ? (text(deliveryRefInput).slice(0, 160) || `TOPUP-REF-${String(order.id).padStart(6, '0')}`)
      : null;

    if (approved) {
      await connection.execute(
        `UPDATE topup_orders
         SET payment_status = 'PAID', status = 'COMPLETED', paid_at = NOW(), completed_at = NOW(), delivery_ref = ?
         WHERE id = ? AND tenant_id = ?`,
        [deliveryRef, orderId, tenantId]
      );
    } else {
      await connection.execute(
        `UPDATE topup_orders
         SET payment_status = 'FAILED', status = 'FAILED'
         WHERE id = ? AND tenant_id = ?`,
        [orderId, tenantId]
      );
    }

    await createTopupResultNotification(connection, {
      orderId,
      userId: Number(order.user_id),
      orderNumber: order.order_number,
      gameName: order.game_name,
      packageName: order.package_name_snapshot,
      approved
    });
    await createActivityLog(connection, {
      userId: adminUserId,
      action: approved ? 'TOPUP_COMPLETED' : 'TOPUP_FAILED',
      entityType: 'TOPUP_ORDER',
      entityId: orderId,
      description: `${approved ? 'Menyelesaikan' : 'Menolak'} order top up ${order.order_number}`
    });

    await connection.commit();

    const [updatedRows] = await connection.execute(
      `SELECT to_ord.*, u.name AS customer_name, u.email AS customer_email,
              t.store_name, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
              DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              DATE_FORMAT(to_ord.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at,
              DATE_FORMAT(to_ord.completed_at, '%Y-%m-%d %H:%i:%s') AS completed_at
       FROM topup_orders to_ord
       INNER JOIN users u ON u.id = to_ord.user_id
       INNER JOIN tenants t ON t.id = to_ord.tenant_id
       INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
       WHERE to_ord.id = ? LIMIT 1`,
      [orderId]
    );

    return {
      status: 200,
      payload: {
        success: true,
        message: approved ? 'Pembayaran dikonfirmasi dan top up selesai dikirim.' : 'Order top up ditolak.',
        data: mapTopupOrder(updatedRows[0])
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Process topup decision error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal memproses order top up.' } };
  } finally {
    connection.release();
  }
}

async function listAdminTopupGames() {
  const [rows] = await database.execute(
    `SELECT tg.*, COUNT(tp.id) AS package_count
     FROM topup_games tg
     LEFT JOIN topup_packages tp ON tp.topup_game_id = tg.id
     GROUP BY tg.id
     ORDER BY tg.name ASC`
  );
  return { status: 200, payload: { success: true, data: rows.map(mapTopupGame) } };
}

async function listAdminTopupOrders() {
  const [rows] = await database.execute(
    `SELECT to_ord.*, u.name AS customer_name, u.email AS customer_email,
            t.store_name, tg.name AS game_name, tg.slug AS game_slug, tg.currency_name,
            DATE_FORMAT(to_ord.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(to_ord.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at,
            DATE_FORMAT(to_ord.completed_at, '%Y-%m-%d %H:%i:%s') AS completed_at
     FROM topup_orders to_ord
     INNER JOIN users u ON u.id = to_ord.user_id
     INNER JOIN tenants t ON t.id = to_ord.tenant_id
     INNER JOIN topup_games tg ON tg.id = to_ord.topup_game_id
     ORDER BY to_ord.created_at DESC, to_ord.id DESC`
  );
  return { status: 200, payload: { success: true, data: rows.map(mapTopupOrder) } };
}

module.exports = {
  listPublicTopupGames,
  getPublicTopupGameDetail,
  createTopupOrder,
  listCustomerTopupOrders,
  getCustomerTopupOrderById,
  confirmTopupPaymentSubmitted,
  listStoreTopupPackages,
  createStoreTopupPackage,
  updateStoreTopupPackage,
  deleteStoreTopupPackage,
  listStoreTopupOrders,
  getStoreTopupOrderById,
  processStoreTopupDecision,
  listAdminTopupGames,
  listAdminTopupOrders
};
