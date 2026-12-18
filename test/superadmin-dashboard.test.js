const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../backend/app');
const database = require('../backend/config/database');

const users = {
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

async function login(baseUrl, credentials) {
  const response = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: credentials[0], password: credentials[1] })
  });
  assert.equal(response.status, 200);
  return response.body.token;
}

function authorization(token) {
  return { Authorization: `Bearer ${token}` };
}

async function run() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const endpoints = [
    '/api/superadmin/dashboard/summary',
    '/api/superadmin/dashboard/sales',
    '/api/superadmin/dashboard/tenants',
    '/api/superadmin/dashboard/recent-orders',
    '/api/superadmin/dashboard/top-games',
    '/api/superadmin/dashboard/top-stores'
  ];

  try {
    const superadminToken = await login(baseUrl, users.superadmin);
    const storeAdminToken = await login(baseUrl, users.storeAdmin);
    const customerToken = await login(baseUrl, users.customer);

    for (const endpoint of endpoints) {
      const response = await request(baseUrl, endpoint, { headers: authorization(superadminToken) });
      assert.equal(response.status, 200, `SUPERADMIN gagal mengakses ${endpoint}`);
      assert.equal(response.body.success, true);
      assert.ok(Array.isArray(response.body.data) || typeof response.body.data === 'object');
    }

    const summary = await request(baseUrl, '/api/superadmin/dashboard/summary?period=30d', { headers: authorization(superadminToken) });
    assert.equal(summary.status, 200);
    for (const field of ['total_users', 'total_customers', 'total_store_admins', 'total_tenants', 'active_tenants', 'total_games', 'total_orders', 'total_revenue']) {
      assert.notEqual(summary.body.data[field], undefined, `Field ${field} tidak tersedia`);
      assert.ok(Number.isFinite(Number(summary.body.data[field])), `Field ${field} bukan angka valid`);
    }

    const sales = await request(baseUrl, '/api/superadmin/dashboard/sales?period=today', { headers: authorization(superadminToken) });
    assert.equal(sales.status, 200);
    assert.ok(sales.body.data.every(item => item.revenue >= 0 && item.orders >= 0));

    for (const token of [storeAdminToken, customerToken]) {
      for (const endpoint of endpoints) {
        const response = await request(baseUrl, endpoint, { headers: authorization(token) });
        assert.equal(response.status, 403, `Role non-superadmin tidak ditolak pada ${endpoint}`);
      }
    }

    for (const endpoint of endpoints) {
      const response = await request(baseUrl, endpoint);
      assert.equal(response.status, 401, `Request tanpa token tidak ditolak pada ${endpoint}`);
    }

    console.log('Dashboard tests passed: SUPERADMIN 200, STORE_ADMIN 403, CUSTOMER 403, no token 401.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
