const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../backend/app');
const database = require('../backend/config/database');

const credentials = {
  superadmin: ['superadmin@gamehub.local', 'password123'],
  adminA: ['admin.nusantara@gamehub.local', 'password123'],
  adminB: ['admin.digital@gamehub.local', 'password123'],
  customer: ['customer@gamehub.local', 'password123']
};

async function request(baseUrl, path, options = {}) { const response = await fetch(`${baseUrl}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } }); return { status: response.status, body: await response.json().catch(() => ({})) }; }
async function login(baseUrl, [email, password]) { const result = await request(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); assert.equal(result.status, 200); return result.body.token; }
function auth(token) { return { Authorization: `Bearer ${token}` }; }

async function run() {
  const server = http.createServer(app); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now(); let keyId; let bulkKeys = [];
  try {
    const tokens = { superadmin: await login(baseUrl, credentials.superadmin), adminA: await login(baseUrl, credentials.adminA), adminB: await login(baseUrl, credentials.adminB), customer: await login(baseUrl, credentials.customer) };

    const list = await request(baseUrl, '/api/game-keys?status=AVAILABLE&page=1&limit=20', { headers: auth(tokens.superadmin) });
    assert.equal(list.status, 200); assert.ok(list.body.data.length > 0); assert.ok(list.body.data.every(key => key.license_key_masked && !Object.hasOwn(key, 'license_key')));

    const own = await request(baseUrl, '/api/game-keys/my-store?tenant_id=2', { headers: auth(tokens.adminA) });
    assert.equal(own.status, 200); assert.ok(own.body.data.every(key => key.tenant_id === 1));

    const create = await request(baseUrl, '/api/game-keys', { method: 'POST', headers: auth(tokens.adminA), body: JSON.stringify({ game_id: 1, tenant_id: 2, license_key: `TEMP-${suffix}-0001` }) });
    assert.equal(create.status, 201); keyId = create.body.data.id; assert.equal(create.body.data.license_key_masked, `TEMP-****-****-0001`.slice(0, 4) + '-****-****-' + `TEMP-${suffix}-0001`.slice(-4)); assert.ok(!Object.hasOwn(create.body.data, 'license_key'));

    const reveal = await request(baseUrl, `/api/game-keys/${keyId}/reveal`, { method: 'POST', headers: auth(tokens.adminA) });
    assert.equal(reveal.status, 200); assert.equal(reveal.body.license_key, `TEMP-${suffix}-0001`);

    const bulk = [`TEMP-${suffix}-0002`, `TEMP-${suffix}-0003`, `TEMP-${suffix}-0003`, `TEMP-${suffix}-0004`];
    const bulkResult = await request(baseUrl, '/api/game-keys/bulk', { method: 'POST', headers: auth(tokens.adminA), body: JSON.stringify({ game_id: 1, license_keys: bulk }) });
    assert.equal(bulkResult.status, 201); assert.equal(bulkResult.body.data.inserted, 3); assert.equal(bulkResult.body.data.duplicates, 1); bulkKeys = bulk.filter((value, index) => bulk.indexOf(value) === index);

    const duplicate = await request(baseUrl, '/api/game-keys', { method: 'POST', headers: auth(tokens.adminA), body: JSON.stringify({ game_id: 1, license_key: `TEMP-${suffix}-0001` }) });
    assert.equal(duplicate.status, 409);

    const crossTenant = await request(baseUrl, `/api/game-keys/13`, { headers: auth(tokens.adminA) });
    assert.equal(crossTenant.status, 404);
    const crossReveal = await request(baseUrl, '/api/game-keys/13/reveal', { method: 'POST', headers: auth(tokens.adminA) });
    assert.equal(crossReveal.status, 404);
    const crossDelete = await request(baseUrl, '/api/game-keys/13', { method: 'DELETE', headers: auth(tokens.adminA) });
    assert.equal(crossDelete.status, 404);
    assert.equal((await request(baseUrl, '/api/game-keys/my-store', { headers: auth(tokens.adminB) })).body.data.every(key => key.tenant_id === 2), true);

    const stats = await request(baseUrl, '/api/game-keys/stats', { headers: auth(tokens.adminA) });
    assert.equal(stats.status, 200); assert.ok(stats.body.data.total_keys >= stats.body.data.available_keys);
    const injection = await request(baseUrl, "/api/game-keys?search='%20OR%201=1%20--", { headers: auth(tokens.superadmin) });
    assert.equal(injection.status, 200);

    const soldKey = await database.execute("SELECT id FROM game_keys WHERE game_id = 1 AND status = 'AVAILABLE' LIMIT 1"); const soldId = soldKey[0][0].id;
    await database.execute("UPDATE game_keys SET status = 'SOLD', sold_at = NOW() WHERE id = ?", [soldId]);
    const soldDelete = await request(baseUrl, `/api/game-keys/${soldId}`, { method: 'DELETE', headers: auth(tokens.adminA) });
    assert.equal(soldDelete.status, 409);
    await database.execute("UPDATE game_keys SET status = 'AVAILABLE', sold_at = NULL WHERE id = ?", [soldId]);

    for (const path of ['/api/game-keys', `/api/game-keys/${keyId}`, `/api/game-keys/${keyId}/reveal`]) {
      const response = await request(baseUrl, path, { headers: auth(tokens.customer), method: path.endsWith('reveal') ? 'POST' : 'GET' }); assert.equal(response.status, 403);
    }
    assert.equal((await request(baseUrl, '/api/game-keys')).status, 401);
    const deleted = await request(baseUrl, `/api/game-keys/${keyId}`, { method: 'DELETE', headers: auth(tokens.superadmin) }); assert.equal(deleted.status, 200); keyId = null;
    console.log('Game key tests passed: masking, reveal, bulk duplicates, stats, SOLD protection, tenant IDOR, and role authorization.');
  } finally {
    if (keyId) await database.execute('DELETE FROM game_keys WHERE id = ?', [keyId]).catch(() => {});
    if (bulkKeys.length) await database.execute(`DELETE FROM game_keys WHERE license_key IN (${bulkKeys.map(() => '?').join(',')})`, bulkKeys).catch(() => {});
    await new Promise(resolve => server.close(resolve)); await database.end();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
