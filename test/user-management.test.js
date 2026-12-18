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
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  assert.equal(result.status, 200);
  return result.body.token;
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function run() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const email = `stage7-${Date.now()}@gamehub.local`;
  let createdId;

  try {
    const superadminToken = await login(baseUrl, credentials.superadmin);
    const storeAdminToken = await login(baseUrl, credentials.storeAdmin);
    const customerToken = await login(baseUrl, credentials.customer);

    const list = await request(baseUrl, '/api/users?page=1&limit=2&role=STORE_ADMIN&status=ACTIVE', { headers: auth(superadminToken) });
    assert.equal(list.status, 200);
    assert.equal(list.body.pagination.page, 1);
    assert.equal(list.body.pagination.limit, 2);
    assert.ok(list.body.data.every(user => user.role === 'STORE_ADMIN' && user.status === 'ACTIVE'));
    assert.ok(list.body.data.every(user => !Object.hasOwn(user, 'password') && !Object.hasOwn(user, 'password_hash')));

    const created = await request(baseUrl, '/api/users', {
      method: 'POST',
      headers: auth(superadminToken),
      body: JSON.stringify({
        name: 'Stage Seven Admin', email, password: 'password123', phone: '081234567890',
        role: 'STORE_ADMIN', tenant_id: 1, password_hash: 'must-be-ignored'
      })
    });
    assert.equal(created.status, 201);
    createdId = created.body.data.id;
    assert.equal(created.body.data.role, 'STORE_ADMIN');
    assert.ok(!Object.hasOwn(created.body.data, 'password'));
    assert.ok(!Object.hasOwn(created.body.data, 'password_hash'));

    const detail = await request(baseUrl, `/api/users/${createdId}`, { headers: auth(superadminToken) });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.tenants[0].id, 1);
    assert.ok(!Object.hasOwn(detail.body.data, 'password'));

    const invalidTenant = await request(baseUrl, '/api/users', {
      method: 'POST', headers: auth(superadminToken),
      body: JSON.stringify({ name: 'Invalid Tenant', email: `invalid-${Date.now()}@gamehub.local`, password: 'password123', role: 'STORE_ADMIN', tenant_id: 99999 })
    });
    assert.equal(invalidTenant.status, 400);

    const updated = await request(baseUrl, `/api/users/${createdId}`, {
      method: 'PUT', headers: auth(superadminToken),
      body: JSON.stringify({ id: 99999, name: 'Stage Seven Customer', email, phone: '080000000000', role: 'CUSTOMER', tenant_id: 2, password_hash: 'must-be-ignored' })
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.role, 'CUSTOMER');

    const relationAfterRoleChange = await request(baseUrl, `/api/users/${createdId}`, { headers: auth(superadminToken) });
    assert.equal(relationAfterRoleChange.body.data.tenants.length, 0);

    const passwordChange = await request(baseUrl, `/api/users/${createdId}/password`, {
      method: 'PATCH', headers: auth(superadminToken), body: JSON.stringify({ new_password: 'newpassword123' })
    });
    assert.equal(passwordChange.status, 200);
    const loginAfterPasswordChange = await login(baseUrl, [email, 'newpassword123']);
    assert.ok(loginAfterPasswordChange);

    const status = await request(baseUrl, `/api/users/${createdId}/status`, {
      method: 'PATCH', headers: auth(superadminToken), body: JSON.stringify({ status: 'SUSPENDED' })
    });
    assert.equal(status.status, 200);
    const suspendedLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password: 'newpassword123' })
    });
    assert.equal(suspendedLogin.status, 403);

    const disabled = await request(baseUrl, `/api/users/${createdId}`, { method: 'DELETE', headers: auth(superadminToken) });
    assert.equal(disabled.status, 200);
    assert.match(disabled.body.message, /dinonaktifkan/i);

    const lastSuperadmin = await request(baseUrl, '/api/users/1/status', {
      method: 'PATCH', headers: auth(superadminToken), body: JSON.stringify({ status: 'INACTIVE' })
    });
    assert.equal(lastSuperadmin.status, 409);

    for (const token of [storeAdminToken, customerToken]) {
      const denied = await request(baseUrl, '/api/users', { headers: auth(token) });
      assert.equal(denied.status, 403);
      const deniedCreate = await request(baseUrl, '/api/users', { method: 'POST', headers: auth(token), body: JSON.stringify({ name: 'Nope', email: `nope-${Date.now()}@gamehub.local`, password: 'password123', role: 'SUPERADMIN' }) });
      assert.equal(deniedCreate.status, 403);
    }

    const noToken = await request(baseUrl, '/api/users');
    assert.equal(noToken.status, 401);
    console.log('User management tests passed: CRUD controls, tenant relation, password/status, filters, and authorization.');
  } finally {
    if (createdId) await database.execute('DELETE FROM users WHERE id = ?', [createdId]).catch(() => {});
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
