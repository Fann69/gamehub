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
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now();

  try {
    const customerEmail = `customer.dashboard.${suffix}@gamehub.local`;
    const customerName = `Customer Dashboard ${suffix}`;
    const register = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: customerName,
        email: customerEmail,
        password: 'password123',
        phone: '08112223344'
      })
    });
    assert.equal(register.status, 201, JSON.stringify(register.body));

    const customerId = Number((await database.execute('SELECT id FROM users WHERE email = ?', [customerEmail]))[0][0].id);

    const gameInsert = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, price, discount, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [1, 1, `Customer Dashboard Game ${suffix}`, `customer-dashboard-game-${suffix}`, 'Game customer dashboard', 'Dev', 'Pub', 'PC', 150000, 0, 5]
    );
    const gameId = Number(gameInsert[0].insertId);

    const keyA = await database.execute('INSERT INTO game_keys (game_id, license_key, status, sold_at) VALUES (?, ?, "SOLD", NOW())', [gameId, `CUSTOMER-KEY-A-${suffix}`]);
    const keyB = await database.execute('INSERT INTO game_keys (game_id, license_key, status, sold_at) VALUES (?, ?, "SOLD", NOW())', [gameId, `CUSTOMER-KEY-B-${suffix}`]);

    const [orderA] = await database.execute(
      'INSERT INTO orders (order_number, user_id, total_amount, status, payment_status) VALUES (?, ?, ?, "COMPLETED", "PAID")',
      [`ORD-CUST-A-${suffix}`, customerId, 300000]
    );
    await database.execute(
      'INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [orderA.insertId, 1, gameId, keyA[0].insertId, 1, 150000, 150000]
    );
    await database.execute(
      'INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [orderA.insertId, 1, gameId, keyB[0].insertId, 1, 150000, 150000]
    );

    const [orderB] = await database.execute(
      'INSERT INTO orders (order_number, user_id, total_amount, status, payment_status) VALUES (?, ?, ?, "PENDING", "UNPAID")',
      [`ORD-CUST-B-${suffix}`, customerId, 50000]
    );
    await database.execute(
      'INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [orderB.insertId, 1, gameId, null, 1, 50000, 50000]
    );

    const customerToken = await login(baseUrl, customerEmail);
    const summary = await request(baseUrl, '/api/customer/dashboard/summary', { headers: auth(customerToken) });
    assert.equal(summary.status, 200, JSON.stringify(summary.body));
    assert.equal(summary.body.data.total_orders, 2, JSON.stringify(summary.body));
    assert.equal(summary.body.data.completed_orders, 1, JSON.stringify(summary.body));
    assert.equal(summary.body.data.total_spent, 300000, JSON.stringify(summary.body));
    assert.equal(summary.body.data.owned_games, 1, JSON.stringify(summary.body));
    assert.equal(summary.body.data.owned_game_keys, 2, JSON.stringify(summary.body));

    const library = await request(baseUrl, '/api/customer/library', { headers: auth(customerToken) });
    assert.equal(library.status, 200, JSON.stringify(library.body));
    assert.equal(library.body.data.length, 1, JSON.stringify(library.body));
    assert.equal(library.body.data[0].game_id, gameId, JSON.stringify(library.body));

    const profile = await request(baseUrl, '/api/customer/profile', { headers: auth(customerToken) });
    assert.equal(profile.status, 200, JSON.stringify(profile.body));
    assert.equal(profile.body.data.email, customerEmail, JSON.stringify(profile.body));

    const unauthorized = await request(baseUrl, '/api/customer/dashboard/summary', {
      headers: { Authorization: 'Bearer invalid-token' }
    });
    assert.equal(unauthorized.status, 401, JSON.stringify(unauthorized.body));

    const customer2Email = `customer.dashboard.other.${suffix}@gamehub.local`;
    const customer2 = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: `Other Customer ${suffix}`, email: customer2Email, password: 'password123', phone: '08112223355' })
    });
    assert.equal(customer2.status, 201, JSON.stringify(customer2.body));
    const customer2Token = await login(baseUrl, customer2Email);
    const summaryOther = await request(baseUrl, '/api/customer/dashboard/summary', { headers: auth(customer2Token) });
    assert.equal(summaryOther.status, 200, JSON.stringify(summaryOther.body));
    assert.equal(summaryOther.body.data.total_orders, 0, JSON.stringify(summaryOther.body));

    console.log('Customer dashboard tests passed: summary, library, profile scope, and access control.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
