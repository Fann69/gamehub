const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { spawnSync } = require('node:child_process');

async function resetDatabase() {
  const sql = fs.readFileSync(path.join(__dirname, '../database/database.sql'), 'utf8');
  const cleaned = sql.replace(/CREATE DATABASE IF NOT EXISTS game_marketplace[\s\S]*?USE game_marketplace;\s*/i, '');
  const conn = await mysql.createConnection({ host: 'localhost', user: 'root', password: '', database: 'mysql', multipleStatements: true });
  await conn.query('DROP DATABASE IF EXISTS game_marketplace; CREATE DATABASE game_marketplace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;');
  await conn.end();
  const db = await mysql.createConnection({ host: 'localhost', user: 'root', password: '', database: 'game_marketplace', multipleStatements: true });
  await db.query(cleaned);
  await db.end();
}

(async () => {
  const testDir = __dirname;
  const files = fs.readdirSync(testDir)
    .filter((file) => file.endsWith('.test.js') && file !== 'run-all-tests.js')
    .sort();

  for (const file of files) {
    console.log(`--- RUN ${file} ---`);
    await resetDatabase();
    const res = spawnSync(process.execPath, [path.join(testDir, file)], { stdio: 'inherit' });
    if (res.status !== 0) process.exit(res.status ?? 1);
  }

  console.log('ALL TESTS PASSED');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
