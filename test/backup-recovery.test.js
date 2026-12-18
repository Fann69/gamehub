const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const app = require('../backend/app');
const database = require('../backend/config/database');
const { BACKUP_DIR } = require('../backend/services/backupService');

async function request(baseUrl, urlPath, options = {}) {
  const response = await fetch(`${baseUrl}${urlPath}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const text = await response.text();
  let body = {};
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { status: response.status, body, headers: response.headers };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function login(baseUrl, email, password = 'password123') {
  const res = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token;
}

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let createdFilename = null;

  try {
    const superToken = await login(baseUrl, 'superadmin@gamehub.local');
    const storeToken = await login(baseUrl, 'admin.nusantara@gamehub.local');
    const customerToken = await login(baseUrl, 'customer@gamehub.local');

    // Security headers check
    const apiPing = await request(baseUrl, '/api');
    assert.equal(apiPing.status, 200);
    assert.equal(apiPing.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(apiPing.headers.get('x-frame-options'), 'SAMEORIGIN');

    // Authorization checks
    assert.equal((await request(baseUrl, '/api/admin/backups')).status, 401);
    assert.equal((await request(baseUrl, '/api/admin/backups', { headers: auth(storeToken) })).status, 403);
    assert.equal((await request(baseUrl, '/api/admin/backups', { headers: auth(customerToken) })).status, 403);
    assert.equal((await request(baseUrl, '/api/admin/backups/bad!file.sql/download', { headers: auth(superToken) })).status, 400);
    const traversal = await request(baseUrl, '/api/admin/backups/..%2Fdatabase.sql/download', { headers: auth(superToken) });
    assert.ok([400, 404].includes(traversal.status));

    // Create backup snapshot
    const created = await request(baseUrl, '/api/admin/backups', {
      method: 'POST',
      headers: auth(superToken),
      body: JSON.stringify({ label: 'test-snap' })
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    createdFilename = created.body.data.filename;
    assert.ok(createdFilename.endsWith('.sql'));
    assert.ok(created.body.data.tables_count >= 19);

    // List backups & database objects
    const listed = await request(baseUrl, '/api/admin/backups', { headers: auth(superToken) });
    assert.equal(listed.status, 200);
    assert.ok(listed.body.data.backups.some((b) => b.filename === createdFilename));
    assert.ok(listed.body.data.overview.tables.some((t) => t.table_name === 'v_public_game_catalog' && t.table_type === 'VIEW'));

    // Download backup
    const downloaded = await request(baseUrl, `/api/admin/backups/${encodeURIComponent(createdFilename)}/download`, {
      headers: auth(superToken)
    });
    assert.equal(downloaded.status, 200);
    assert.ok(downloaded.body.raw.includes('CREATE TABLE `users`'));

    // Modify temporary data, then restore from snapshot and verify recovery
    const tempSlug = `temp-before-restore-${Date.now()}`;
    await database.execute(
      "INSERT INTO categories (name, slug, description, status) VALUES (?, ?, 'Temp', 'ACTIVE')",
      ['Temp Category', tempSlug]
    );
    const [beforeRestore] = await database.execute('SELECT id FROM categories WHERE slug = ?', [tempSlug]);
    assert.equal(beforeRestore.length, 1);

    const restored = await request(baseUrl, `/api/admin/backups/${encodeURIComponent(createdFilename)}/restore`, {
      method: 'POST',
      headers: auth(superToken)
    });
    assert.equal(restored.status, 200, JSON.stringify(restored.body));

    const [afterRestore] = await database.execute('SELECT id FROM categories WHERE slug = ?', [tempSlug]);
    assert.equal(afterRestore.length, 0, 'Data sementara setelah snapshot harus terhapus setelah restore');

    // Delete snapshot
    const deleted = await request(baseUrl, `/api/admin/backups/${encodeURIComponent(createdFilename)}`, {
      method: 'DELETE',
      headers: auth(superToken)
    });
    assert.equal(deleted.status, 200);
    createdFilename = null;

    console.log('Backup & Recovery tests passed: security headers, SUPERADMIN authorization, SQL snapshot, download, restore recovery, and cleanup.');
  } finally {
    if (createdFilename) {
      const target = path.join(BACKUP_DIR, createdFilename);
      if (fs.existsSync(target)) fs.unlinkSync(target);
    }
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
