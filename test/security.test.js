const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../backend/app');
const database = require('../backend/config/database');

const users = {
  superadmin: ['superadmin@gamehub.local', 'password123'],
  adminA: ['admin.nusantara@gamehub.local', 'password123'],
  adminB: ['admin.digital@gamehub.local', 'password123'],
  customer: ['customer@gamehub.local', 'password123']
};

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

async function login(baseUrl, credentials) {
  const result = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: credentials[0], password: credentials[1] })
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

  try {
    const tokens = {
      superadmin: await login(baseUrl, users.superadmin),
      adminA: await login(baseUrl, users.adminA),
      adminB: await login(baseUrl, users.adminB),
      customer: await login(baseUrl, users.customer)
    };

    const ownStore = await request(baseUrl, '/api/tenants/my-store', { headers: auth(tokens.adminA) });
    assert.equal(ownStore.status, 200);
    assert.equal(ownStore.body.data.id, 1);

    for (const method of ['GET', 'PUT', 'DELETE']) {
      const result = await request(baseUrl, '/api/tenants/2', {
        method,
        headers: auth(tokens.adminA),
        body: method === 'PUT' ? JSON.stringify({ store_name: 'Tidak boleh' }) : undefined
      });
      assert.equal(result.status, 403, `Admin A harus ditolak untuk ${method} tenant B`);
    }

    const adminBCrossTenant = await request(baseUrl, '/api/tenants/1', { headers: auth(tokens.adminB) });
    assert.equal(adminBCrossTenant.status, 403);

    const manipulatedBody = await request(baseUrl, '/api/tenants/my-store', {
      method: 'PUT',
      headers: auth(tokens.adminA),
      body: JSON.stringify({
        tenant_id: 2,
        store_name: ownStore.body.data.store_name,
        description: ownStore.body.data.description,
        email: ownStore.body.data.email,
        phone: ownStore.body.data.phone,
        address: ownStore.body.data.address
      })
    });
    assert.equal(manipulatedBody.status, 200);
    assert.equal(manipulatedBody.body.data.id, 1);

    for (const tenantId of [1, 2]) {
      const superadminResult = await request(baseUrl, `/api/tenants/${tenantId}`, { headers: auth(tokens.superadmin) });
      assert.equal(superadminResult.status, 200);
    }

    const publicStores = await request(baseUrl, '/api/public/tenants');
    assert.equal(publicStores.status, 200);
    assert.ok(Array.isArray(publicStores.body.data));

    const customerAdmin = await request(baseUrl, '/api/tenants', { headers: auth(tokens.customer) });
    assert.equal(customerAdmin.status, 403);

    console.log('Security tests passed: authentication, role authorization, tenant isolation, IDOR, and public access.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
