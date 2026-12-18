const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../backend/app');
const database = require('../backend/config/database');

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

async function login(baseUrl, email) {
  const response = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'password123' })
  });
  assert.equal(response.status, 200, `Login gagal untuk ${email}: ${JSON.stringify(response.body)}`);
  return response.body.token;
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function run() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now();

  try {
    const customerEmail = `store-admin-customer-${suffix}@gamehub.local`;
    const customer = {
      name: 'Store Admin Customer',
      email: customerEmail,
      password: 'password123',
      phone: '081100000099'
    };
    const register = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(customer)
    });
    assert.equal(register.status, 201, JSON.stringify(register.body));

    const customerId = await database.execute('SELECT id FROM users WHERE email = ?', [customerEmail]).then(([rows]) => Number(rows[0].id));

    const [tenant1Game] = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, price, discount, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [1, 1, `Store Admin Game A ${suffix}`, `store-admin-game-a-${suffix}`, 'Game tenant 1', 'Dev', 'Pub', 'PC', 100000, 0, 3]
    );
    const tenant1GameId = Number(tenant1Game.insertId);
    const [tenant2Game] = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, price, discount, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [2, 2, `Store Admin Game B ${suffix}`, `store-admin-game-b-${suffix}`, 'Game tenant 2', 'Dev', 'Pub', 'PC', 200000, 0, 2]
    );
    const tenant2GameId = Number(tenant2Game.insertId);

    const [tenant1Key] = await database.execute('INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, "AVAILABLE")', [tenant1GameId, `SA-KEY-A-${suffix}`]);
    const [tenant2Key] = await database.execute('INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, "AVAILABLE")', [tenant2GameId, `SA-KEY-B-${suffix}`]);

    const [order1] = await database.execute(
      'INSERT INTO orders (order_number, user_id, total_amount, status, payment_status) VALUES (?, ?, ?, "COMPLETED", "PAID")',
      [`ORD-TENANT1-${suffix}`, customerId, 100000]
    );
    const order1Id = Number(order1.insertId);
    await database.execute(
      'INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [order1Id, 1, tenant1GameId, tenant1Key.insertId, 1, 100000, 100000]
    );

    const [order2] = await database.execute(
      'INSERT INTO orders (order_number, user_id, total_amount, status, payment_status) VALUES (?, ?, ?, "COMPLETED", "PAID")',
      [`ORD-TENANT2-${suffix}`, customerId, 200000]
    );
    const order2Id = Number(order2.insertId);
    await database.execute(
      'INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [order2Id, 2, tenant2GameId, tenant2Key.insertId, 1, 200000, 200000]
    );

    const adminAToken = await login(baseUrl, 'admin.nusantara@gamehub.local');
    const adminATenantSummary = await request(baseUrl, '/api/store/dashboard/summary', { headers: auth(adminAToken) });
    assert.equal(adminATenantSummary.status, 200, JSON.stringify(adminATenantSummary.body));
    assert.equal(adminATenantSummary.body.data.tenant_id, 1);
    assert.ok(adminATenantSummary.body.data.total_revenue >= 100000);

    const tenantIdManipulation = await request(baseUrl, '/api/store/dashboard/summary?tenant_id=999', { headers: auth(adminAToken) });
    assert.equal(tenantIdManipulation.status, 200, JSON.stringify(tenantIdManipulation.body));
    assert.equal(tenantIdManipulation.body.data.tenant_id, 1);

    const adminBToken = await login(baseUrl, 'admin.digital@gamehub.local');
    const adminBSummary = await request(baseUrl, '/api/store/dashboard/summary', { headers: auth(adminBToken) });
    assert.equal(adminBSummary.status, 200, JSON.stringify(adminBSummary.body));
    assert.equal(adminBSummary.body.data.tenant_id, 2);
    assert.ok(adminBSummary.body.data.total_revenue >= 200000);

    const crossTenantOrder = await request(baseUrl, `/api/store/orders/${order1Id}`, { headers: auth(adminBToken) });
    assert.equal(crossTenantOrder.status, 404, JSON.stringify(crossTenantOrder.body));

    const customerToken = await login(baseUrl, customerEmail);
    const customerDashboard = await request(baseUrl, '/api/store/dashboard/summary', { headers: auth(customerToken) });
    assert.equal(customerDashboard.status, 403, JSON.stringify(customerDashboard.body));

    console.log('Store-admin dashboard tests passed: tenant isolation, revenue scoping, and access control.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
