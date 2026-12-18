const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../backend/app');
const database = require('../backend/config/database');

const credentials = {
  superadmin: ['superadmin@gamehub.local', 'password123'],
  storeAdmin: ['admin.nusantara@gamehub.local', 'password123'],
  customer: ['customer@gamehub.local', 'password123']
};

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

async function login(baseUrl, [email, password]) {
  const result = await request(baseUrl, '/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password })
  });
  assert.equal(result.status, 200);
  return result.body.token;
}

function auth(token) { return { Authorization: `Bearer ${token}` }; }

async function run() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let createdId;

  try {
    const superadminToken = await login(baseUrl, credentials.superadmin);
    const storeAdminToken = await login(baseUrl, credentials.storeAdmin);
    const customerToken = await login(baseUrl, credentials.customer);

    const list = await request(baseUrl, '/api/categories?search=action&status=ACTIVE&page=1&limit=10', { headers: auth(superadminToken) });
    assert.equal(list.status, 200);
    assert.ok(list.body.data.some(category => category.slug === 'action'));
    assert.ok(list.body.data.every(category => !Object.hasOwn(category, 'password')));

    const created = await request(baseUrl, '/api/categories', {
      method: 'POST', headers: auth(superadminToken),
      body: JSON.stringify({ id: 99999, name: `Stage Eight ${Date.now()}`, description: 'Kategori sementara', status: 'INACTIVE', tenant_id: 999 })
    });
    assert.equal(created.status, 201);
    createdId = created.body.data.id;
    assert.equal(created.body.data.status, 'ACTIVE');
    assert.match(created.body.data.slug, /^stage-eight-/);

    const detail = await request(baseUrl, `/api/categories/${createdId}`, { headers: auth(superadminToken) });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.total_games, 0);

    const updated = await request(baseUrl, `/api/categories/${createdId}`, {
      method: 'PUT', headers: auth(superadminToken),
      body: JSON.stringify({ id: 1, name: `Updated Category ${Date.now()}`, description: 'Deskripsi baru', total_games: 999, created_at: 'bad', status: 'INACTIVE' })
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.status, 'ACTIVE');
    assert.equal(updated.body.data.total_games, 0);

    const invalidStatus = await request(baseUrl, `/api/categories/${createdId}/status`, {
      method: 'PATCH', headers: auth(superadminToken), body: JSON.stringify({ status: 'HACKED' })
    });
    assert.equal(invalidStatus.status, 400);

    const inactive = await request(baseUrl, `/api/categories/${createdId}/status`, {
      method: 'PATCH', headers: auth(superadminToken), body: JSON.stringify({ status: 'INACTIVE' })
    });
    assert.equal(inactive.status, 200);
    assert.equal(inactive.body.data.status, 'INACTIVE');

    const duplicate = await request(baseUrl, '/api/categories', {
      method: 'POST', headers: auth(superadminToken), body: JSON.stringify({ name: ' Action ', description: 'Duplikat' })
    });
    assert.equal(duplicate.status, 409);

    const usedDelete = await request(baseUrl, '/api/categories/1', { method: 'DELETE', headers: auth(superadminToken) });
    assert.equal(usedDelete.status, 409);

    const invalidId = await request(baseUrl, '/api/categories/abc', { headers: auth(superadminToken) });
    assert.equal(invalidId.status, 400);
    const missing = await request(baseUrl, '/api/categories/999999', { headers: auth(superadminToken) });
    assert.equal(missing.status, 404);

    const injection = await request(baseUrl, "/api/categories?search='%20OR%201=1%20--", { headers: auth(superadminToken) });
    assert.equal(injection.status, 200);

    const deleted = await request(baseUrl, `/api/categories/${createdId}`, { method: 'DELETE', headers: auth(superadminToken) });
    assert.equal(deleted.status, 200);
    createdId = null;

    for (const token of [storeAdminToken, customerToken]) {
      for (const [method, path] of [['GET', '/api/categories'], ['POST', '/api/categories'], ['PUT', '/api/categories/1'], ['PATCH', '/api/categories/1/status'], ['DELETE', '/api/categories/1']]) {
        const response = await request(baseUrl, path, { method, headers: auth(token), body: method === 'POST' ? JSON.stringify({ name: 'Nope' }) : method === 'PUT' ? JSON.stringify({ name: 'Nope' }) : method === 'PATCH' ? JSON.stringify({ status: 'INACTIVE' }) : undefined });
        assert.equal(response.status, 403, `${method} ${path} harus ditolak`);
      }
    }

    const noToken = await request(baseUrl, '/api/categories');
    assert.equal(noToken.status, 401);
    console.log('Category tests passed: CRUD, slug, search, pagination, game protection, validation, and authorization.');
  } finally {
    if (createdId) await database.execute('DELETE FROM categories WHERE id = ?', [createdId]).catch(() => {});
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
