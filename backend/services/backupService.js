const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

const database = require('../config/database');
const { createActivityLog } = require('./notificationService');

const BACKUP_DIR = process.env.VERCEL
  ? '/tmp/gamehub-backups'
  : path.join(__dirname, '../../database/backups');

function ensureBackupDir() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function sanitizeBackupFilename(filename) {
  const base = path.basename(String(filename || '').trim());
  if (!/^[a-zA-Z0-9._-]+\.sql$/.test(base)) {
    return null;
  }
  return base;
}

function resolveSafeBackupPath(filename) {
  const safeName = sanitizeBackupFilename(filename);
  if (!safeName) return null;
  const full = path.resolve(BACKUP_DIR, safeName);
  if (!full.startsWith(path.resolve(BACKUP_DIR) + path.sep)) {
    return null;
  }
  return { safeName, full };
}

async function getDatabaseOverview() {
  const dbName = process.env.DB_NAME || 'game_marketplace';
  const [tables] = await database.execute(
    `SELECT TABLE_NAME AS table_name,
            TABLE_TYPE AS table_type,
            ENGINE AS engine,
            TABLE_ROWS AS approx_rows,
            ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024, 2) AS size_kb
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ?
     ORDER BY TABLE_TYPE ASC, TABLE_NAME ASC`,
    [dbName]
  );
  return {
    database: dbName,
    total_objects: tables.length,
    tables: tables.map((row) => ({
      table_name: row.table_name,
      table_type: row.table_type,
      engine: row.engine || '-',
      approx_rows: Number(row.approx_rows || 0),
      size_kb: Number(row.size_kb || 0)
    }))
  };
}

async function listBackups() {
  ensureBackupDir();
  const entries = fs.readdirSync(BACKUP_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, entry.name));
      return {
        filename: entry.name,
        size_bytes: stat.size,
        size_kb: Number((stat.size / 1024).toFixed(2)),
        created_at: stat.mtime.toISOString().replace('T', ' ').slice(0, 19)
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.filename.localeCompare(a.filename));

  const overview = await getDatabaseOverview();
  return {
    status: 200,
    payload: {
      success: true,
      data: {
        backup_dir: 'database/backups',
        overview,
        backups: files
      }
    }
  };
}

async function createDatabaseBackup(userId = null, label = '') {
  ensureBackupDir();
  const dbName = process.env.DB_NAME || 'game_marketplace';
  const connection = await database.getConnection();

  try {
    const [tableRows] = await connection.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    const tableNames = tableRows.map((row) => Object.values(row)[0]);

    const lines = [
      `-- GameHub Database Logical Backup`,
      `-- Database: ${dbName}`,
      `-- Generated At: ${new Date().toISOString()}`,
      `SET NAMES utf8mb4;`,
      `SET FOREIGN_KEY_CHECKS = 0;`,
      ''
    ];

    let totalRowsBackedUp = 0;

    for (const tableName of tableNames) {
      const safeIdent = `\`${String(tableName).replace(/`/g, '``')}\``;
      const [[createRow]] = await connection.query(`SHOW CREATE TABLE ${safeIdent}`);
      const createSql = createRow['Create Table'];

      lines.push(`DROP TABLE IF EXISTS ${safeIdent};`);
      lines.push(`${createSql};`);
      lines.push('');

      const [rows] = await connection.query(`SELECT * FROM ${safeIdent}`);
      if (rows.length) {
        const cols = Object.keys(rows[0]).map((c) => `\`${c.replace(/`/g, '``')}\``).join(', ');
        const valueChunks = rows.map((row) => {
          const vals = Object.values(row).map((val) => {
            if (val instanceof Date) {
              return connection.escape(val.toISOString().slice(0, 19).replace('T', ' '));
            }
            return connection.escape(val);
          });
          return `(${vals.join(', ')})`;
        });
        lines.push(`INSERT INTO ${safeIdent} (${cols}) VALUES`);
        lines.push(`${valueChunks.join(',\n')};`);
        lines.push('');
        totalRowsBackedUp += rows.length;
      }
    }

    lines.push('SET FOREIGN_KEY_CHECKS = 1;');

    const [viewRows] = await connection.query("SHOW FULL TABLES WHERE Table_type = 'VIEW'");
    for (const vRow of viewRows) {
      const viewName = Object.values(vRow)[0];
      const safeViewIdent = `\`${String(viewName).replace(/`/g, '``')}\``;
      const [[viewCreateRow]] = await connection.query(`SHOW CREATE VIEW ${safeViewIdent}`);
      let createViewSql = viewCreateRow['Create View'];
      createViewSql = createViewSql.replace(/^CREATE\s+ALGORITHM=[^\s]+\s+DEFINER=[^\s]+\s+SQL SECURITY\s+[^\s]+\s+VIEW/i, 'CREATE OR REPLACE VIEW');
      lines.push('');
      lines.push(`DROP VIEW IF EXISTS ${safeViewIdent};`);
      lines.push(`${createViewSql};`);
    }

    const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const cleanLabel = String(label || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    const filename = cleanLabel
      ? `backup_${dbName}_${timestamp}_${cleanLabel}.sql`
      : `backup_${dbName}_${timestamp}.sql`;

    const fullPath = path.join(BACKUP_DIR, filename);
    fs.writeFileSync(fullPath, `${lines.join('\n')}\n`, 'utf8');
    const stat = fs.statSync(fullPath);

    if (userId) {
      await createActivityLog(connection, {
        userId,
        action: 'BACKUP_CREATED',
        entityType: 'DATABASE',
        entityId: null,
        description: `Membuat backup database ${filename} (${tableNames.length} tabel, ${totalRowsBackedUp} baris)`
      });
    }

    return {
      status: 201,
      payload: {
        success: true,
        message: `Backup database ${filename} berhasil dibuat.`,
        data: {
          filename,
          tables_count: tableNames.length,
          rows_count: totalRowsBackedUp,
          size_bytes: stat.size,
          size_kb: Number((stat.size / 1024).toFixed(2)),
          created_at: stat.mtime.toISOString().replace('T', ' ').slice(0, 19)
        }
      }
    };
  } catch (error) {
    console.error('Create database backup error:', error.message);
    return { status: 500, payload: { success: false, message: 'Gagal membuat backup database.' } };
  } finally {
    connection.release();
  }
}

async function restoreDatabaseFromBackup(filename, userId = null) {
  const resolved = resolveSafeBackupPath(filename);
  if (!resolved || !fs.existsSync(resolved.full)) {
    return { status: 404, payload: { success: false, message: 'File backup tidak ditemukan.' } };
  }

  const sqlContent = fs.readFileSync(resolved.full, 'utf8');
  if (!sqlContent.trim()) {
    return { status: 400, payload: { success: false, message: 'File backup kosong.' } };
  }

  const dbConn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'game_marketplace',
    multipleStatements: true
  });

  try {
    await dbConn.query(sqlContent);
    if (userId) {
      await createActivityLog(dbConn, {
        userId,
        action: 'DATABASE_RESTORED',
        entityType: 'DATABASE',
        entityId: null,
        description: `Memulihkan database dari snapshot ${resolved.safeName}`
      });
    }
    return {
      status: 200,
      payload: {
        success: true,
        message: `Database berhasil dipulihkan dari ${resolved.safeName}.`
      }
    };
  } catch (error) {
    console.error('Restore database error:', error.message);
    return { status: 500, payload: { success: false, message: `Gagal memulihkan database: ${error.message}` } };
  } finally {
    await dbConn.end();
  }
}

function deleteBackupFile(filename) {
  const resolved = resolveSafeBackupPath(filename);
  if (!resolved || !fs.existsSync(resolved.full)) {
    return { status: 404, payload: { success: false, message: 'File backup tidak ditemukan.' } };
  }
  fs.unlinkSync(resolved.full);
  return { status: 200, payload: { success: true, message: `File backup ${resolved.safeName} berhasil dihapus.` } };
}

module.exports = {
  BACKUP_DIR,
  resolveSafeBackupPath,
  listBackups,
  createDatabaseBackup,
  restoreDatabaseFromBackup,
  deleteBackupFile
};
