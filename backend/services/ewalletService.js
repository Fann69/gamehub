const database = require('../config/database');
const { createActivityLog } = require('./notificationService');

const ALLOWED_PROVIDERS = new Set(['DANA', 'OVO', 'GOPAY', 'SHOPEEPAY', 'LINKAJA']);

function normalizeProvider(raw) {
  return String(raw || '').trim().toUpperCase();
}

function normalizePhoneAccount(raw) {
  const cleaned = String(raw || '').replace(/[\s()-]/g, '').trim();
  if (/^\+62\d{8,13}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^62\d{8,13}$/.test(cleaned)) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

function isValidWalletNumber(num) {
  return /^08\d{7,13}$/.test(num);
}

function maskAccountNumber(num) {
  const str = String(num || '');
  if (str.length <= 6) return str;
  return `${str.slice(0, 4)}••••${str.slice(-3)}`;
}

function mapWalletRow(row) {
  return {
    id: Number(row.id),
    provider: row.provider,
    account_number: row.account_number,
    account_number_masked: maskAccountNumber(row.account_number),
    account_name: row.account_name || null,
    status: row.status,
    connected_at: row.connected_at,
    updated_at: row.updated_at
  };
}

async function listCustomerEwallets(userId) {
  const [rows] = await database.execute(
    `SELECT id, provider, account_number, account_name, status,
            DATE_FORMAT(connected_at, '%Y-%m-%d %H:%i:%s') AS connected_at,
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
     FROM customer_ewallets
     WHERE user_id = ?
     ORDER BY FIELD(provider, 'DANA', 'OVO', 'GOPAY', 'SHOPEEPAY', 'LINKAJA')`,
    [userId]
  );

  return {
    status: 200,
    payload: {
      success: true,
      data: rows.map(mapWalletRow)
    }
  };
}

async function linkCustomerEwallet(userId, body = {}) {
  const provider = normalizeProvider(body.provider);
  const accountNumber = normalizePhoneAccount(body.account_number);
  const accountName = String(body.account_name || '').trim() || null;

  if (!ALLOWED_PROVIDERS.has(provider)) {
    return { status: 400, payload: { success: false, message: 'Provider e-wallet tidak valid. Pilih DANA, OVO, GoPay, ShopeePay, atau LinkAja.' } };
  }
  if (!isValidWalletNumber(accountNumber)) {
    return { status: 400, payload: { success: false, message: 'Nomor HP e-wallet harus diawali 08 atau +62 (9-15 digit).' } };
  }
  if (accountName && accountName.length > 120) {
    return { status: 400, payload: { success: false, message: 'Nama pemilik akun maksimal 120 karakter.' } };
  }

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();

    const [userRows] = await connection.execute("SELECT id FROM users WHERE id = ? AND status = 'ACTIVE' LIMIT 1", [userId]);
    if (!userRows.length) {
      await connection.rollback();
      return { status: 401, payload: { success: false, message: 'Sesi akun tidak ditemukan. Silakan login ulang.' } };
    }

    await connection.execute(
      `INSERT INTO customer_ewallets (user_id, provider, account_number, account_name, status)
       VALUES (?, ?, ?, ?, 'CONNECTED')
       ON DUPLICATE KEY UPDATE
         account_number = VALUES(account_number),
         account_name = VALUES(account_name),
         status = 'CONNECTED',
         updated_at = CURRENT_TIMESTAMP`,
      [userId, provider, accountNumber, accountName]
    );

    await createActivityLog(connection, {
      userId,
      action: 'EWALLET_LINKED',
      entityType: 'EWALLET',
      entityId: userId,
      description: `Menghubungkan akun ${provider} (${maskAccountNumber(accountNumber)})`
    });

    await connection.commit();

    const [rows] = await connection.execute(
      `SELECT id, provider, account_number, account_name, status,
              DATE_FORMAT(connected_at, '%Y-%m-%d %H:%i:%s') AS connected_at,
              DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
       FROM customer_ewallets
       WHERE user_id = ? AND provider = ? LIMIT 1`,
      [userId, provider]
    );

    return {
      status: 200,
      payload: {
        success: true,
        message: `Akun ${provider} berhasil dihubungkan.`,
        data: mapWalletRow(rows[0])
      }
    };
  } catch (error) {
    await connection.rollback();
    console.error('Link customer ewallet error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal menghubungkan akun e-wallet.' } };
  } finally {
    connection.release();
  }
}

async function unlinkCustomerEwallet(userId, providerRaw) {
  const provider = normalizeProvider(providerRaw);
  if (!ALLOWED_PROVIDERS.has(provider)) {
    return { status: 400, payload: { success: false, message: 'Provider e-wallet tidak valid.' } };
  }

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();

    const [res] = await connection.execute(
      'DELETE FROM customer_ewallets WHERE user_id = ? AND provider = ?',
      [userId, provider]
    );
    if (!res.affectedRows) {
      await connection.rollback();
      return { status: 404, payload: { success: false, message: `Akun ${provider} belum terhubung.` } };
    }

    await createActivityLog(connection, {
      userId,
      action: 'EWALLET_UNLINKED',
      entityType: 'EWALLET',
      entityId: userId,
      description: `Memutuskan koneksi akun ${provider}`
    });

    await connection.commit();
    return { status: 200, payload: { success: true, message: `Koneksi ${provider} berhasil diputuskan.` } };
  } catch (error) {
    await connection.rollback();
    console.error('Unlink customer ewallet error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal memutuskan akun e-wallet.' } };
  } finally {
    connection.release();
  }
}

module.exports = {
  listCustomerEwallets,
  linkCustomerEwallet,
  unlinkCustomerEwallet,
  ALLOWED_PROVIDERS
};
