const database = require('../config/database');

async function reserveGameKeysForOrder(connection, gameId, quantity) {
  const [rows] = await connection.execute(
    `SELECT id
     FROM game_keys
     WHERE game_id = ? AND status = 'AVAILABLE'
     ORDER BY id
     LIMIT ? FOR UPDATE`,
    [gameId, quantity]
  );

  if (rows.length < quantity) {
    return { success: false, message: 'Stock game tidak mencukupi.' };
  }

  for (const row of rows.slice(0, quantity)) {
    const [result] = await connection.execute(
      `UPDATE game_keys
       SET status = 'RESERVED'
       WHERE id = ? AND status = 'AVAILABLE'`,
      [row.id]
    );

    if (!result.affectedRows) {
      return { success: false, message: 'Game key gagal di-reservasi.' };
    }
  }

  return { success: true, reservedIds: rows.slice(0, quantity).map((row) => row.id) };
}

module.exports = { reserveGameKeysForOrder };
