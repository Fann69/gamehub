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
  assert.equal(response.status, 200, `Login gagal untuk ${email}`);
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
  const email = `checkout-${suffix}@gamehub.local`;
  const checkoutCustomer = { name: 'Checkout User', email, password: 'password123', phone: '0811222333' };

  try {
    const register = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(checkoutCustomer)
    });
    assert.equal(register.status, 201);

    const customerToken = await login(baseUrl, checkoutCustomer.email);

    const [gameResult] = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, price, discount, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [1, 1, `Checkout Fixture ${suffix}`, `checkout-fixture-${suffix}`, 'Game test checkout', 'Tester', 'Tester', 'PC', 45000, 0, 5]
    );
    const gameId = Number(gameResult.insertId);
    for (let i = 0; i < 3; i += 1) {
      await database.execute(
        'INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, "AVAILABLE")',
        [gameId, `CHECKOUT-${suffix}-${i}`]
      );
    }

    const addToCart = await request(baseUrl, '/api/cart/items', {
      method: 'POST',
      headers: auth(customerToken),
      body: JSON.stringify({ game_id: gameId, quantity: 1 })
    });
    assert.equal(addToCart.status, 201);

    const preview = await request(baseUrl, '/api/checkout/preview', { headers: auth(customerToken) });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.data.valid, true);
    assert.ok(preview.body.data.summary.total > 0);

    const orderCreate = await request(baseUrl, '/api/checkout', {
      method: 'POST',
      headers: auth(customerToken),
      body: JSON.stringify({ note: 'Checkout test' })
    });
    assert.equal(orderCreate.status, 201, JSON.stringify(orderCreate.body));
    assert.equal(orderCreate.body.data.status, 'PENDING');
    assert.equal(orderCreate.body.data.payment_status, 'UNPAID');
    assert.ok(orderCreate.body.data.order_number.startsWith('ORD-'));

    const list = await request(baseUrl, '/api/orders/my-orders', { headers: auth(customerToken) });
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.body.data));
    assert.ok(list.body.data.some(order => order.order_number === orderCreate.body.data.order_number));

    const details = await request(baseUrl, `/api/orders/${orderCreate.body.data.order_id}`, { headers: auth(customerToken) });
    assert.equal(details.status, 200);
    assert.equal(details.body.data.order_number, orderCreate.body.data.order_number);
    assert.ok(details.body.data.items.length >= 1);

    const currentCart = await request(baseUrl, '/api/cart', { headers: auth(customerToken) });
    assert.equal(currentCart.status, 200);
    assert.equal(currentCart.body.data.items.length, 0);

    const emptyCheckout = await request(baseUrl, '/api/checkout', {
      method: 'POST',
      headers: auth(customerToken),
      body: JSON.stringify({ note: 'empty' })
    });
    assert.equal(emptyCheckout.status, 400);

    const adminToken = await login(baseUrl, 'admin.nusantara@gamehub.local');
    const storeOrders = await request(baseUrl, '/api/store/orders', { headers: auth(adminToken) });
    assert.equal(storeOrders.status, 200);
    assert.ok(Array.isArray(storeOrders.body.data));

    const superadminToken = await login(baseUrl, 'superadmin@gamehub.local');
    const adminOrders = await request(baseUrl, '/api/admin/orders', { headers: auth(superadminToken) });
    assert.equal(adminOrders.status, 200);
    assert.ok(Array.isArray(adminOrders.body.data));

    console.log('Checkout/order tests passed: preview, order creation, item mapping, ownership, empty cart, and admin visibility.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
