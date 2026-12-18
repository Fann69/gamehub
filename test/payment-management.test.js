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

async function login(baseUrl, email, password = 'password123') {
  const response = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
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
    const customerEmail = `payment-customer-${suffix}@gamehub.local`;
    const customer = {
      name: 'Payment Customer',
      email: customerEmail,
      password: 'password123',
      phone: '0811222333'
    };

    const register = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(customer)
    });
    assert.equal(register.status, 201, JSON.stringify(register.body));

    const token = await login(baseUrl, customerEmail, 'password123');

    const [gameResult] = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, price, discount, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [1, 1, `Payment Game ${suffix}`, `payment-game-${suffix}`, 'Game test pembayaran', 'Tester', 'Tester', 'PC', 50000, 0, 5]
    );
    const gameId = Number(gameResult.insertId);
    for (let i = 0; i < 3; i += 1) {
      await database.execute(
        'INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, "AVAILABLE")',
        [gameId, `PAY-GAME-${suffix}-${i}`]
      );
    }

    const addToCart = await request(baseUrl, '/api/cart/items', {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ game_id: gameId, quantity: 1 })
    });
    assert.equal(addToCart.status, 201, JSON.stringify(addToCart.body));

    const checkout = await request(baseUrl, '/api/checkout', {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ note: 'payment flow test' })
    });
    assert.equal(checkout.status, 201, JSON.stringify(checkout.body));
    const orderId = checkout.body.data.order_id;
    const orderNumber = checkout.body.data.order_number;

    const paymentCreate = await request(baseUrl, '/api/payments', {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ order_id: orderId, payment_method: 'QRIS', amount: 1 })
    });
    assert.equal(paymentCreate.status, 201, JSON.stringify(paymentCreate.body));
    assert.equal(paymentCreate.body.data.amount, checkout.body.data.total_amount, 'Payment amount harus sesuai total order');
    assert.equal(paymentCreate.body.data.status, 'PENDING');
    assert.ok(paymentCreate.body.data.transaction_id.startsWith('PAY-'));

    const paymentByOrder = await request(baseUrl, `/api/payments/order/${orderId}`, { headers: auth(token) });
    assert.equal(paymentByOrder.status, 200, JSON.stringify(paymentByOrder.body));
    assert.equal(paymentByOrder.body.data.order_number, orderNumber);
    assert.equal(paymentByOrder.body.data.payment_status, 'UNPAID');

    const simulateSuccess = await request(baseUrl, `/api/payments/${paymentCreate.body.data.id}/simulate-success`, {
      method: 'POST',
      headers: auth(token)
    });
    assert.equal(simulateSuccess.status, 200, JSON.stringify(simulateSuccess.body));
    assert.equal(simulateSuccess.body.data.payment.status, 'SUCCESS');
    assert.equal(simulateSuccess.body.data.order.payment_status, 'PAID');
    assert.equal(simulateSuccess.body.data.order.status, 'COMPLETED');

    const keyList = await request(baseUrl, `/api/orders/${orderId}/keys`, { headers: auth(token) });
    assert.equal(keyList.status, 200, JSON.stringify(keyList.body));
    assert.ok(Array.isArray(keyList.body.data));
    assert.ok(keyList.body.data.length >= 1);

    const doubleSuccess = await request(baseUrl, `/api/payments/${paymentCreate.body.data.id}/simulate-success`, {
      method: 'POST',
      headers: auth(token)
    });
    assert.equal(doubleSuccess.status, 409, JSON.stringify(doubleSuccess.body));

    const secondCustomerEmail = `payment-customer-2-${suffix}@gamehub.local`;
    const secondCustomer = {
      name: 'Other Customer',
      email: secondCustomerEmail,
      password: 'password123',
      phone: '0811999888'
    };
    const secondRegister = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(secondCustomer)
    });
    assert.equal(secondRegister.status, 201, JSON.stringify(secondRegister.body));
    const secondToken = await login(baseUrl, secondCustomerEmail, 'password123');

    const [secondGameResult] = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, developer, publisher, platform, price, discount, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [2, 2, `Payment Game B ${suffix}`, `payment-game-b-${suffix}`, 'Game test pembayaran kedua', 'Tester', 'Tester', 'PC', 75000, 0, 3]
    );
    const secondGameId = Number(secondGameResult.insertId);
    for (let i = 0; i < 2; i += 1) {
      await database.execute(
        'INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, "AVAILABLE")',
        [secondGameId, `PAY-GAME-B-${suffix}-${i}`]
      );
    }

    const secondAddToCart = await request(baseUrl, '/api/cart/items', {
      method: 'POST',
      headers: auth(secondToken),
      body: JSON.stringify({ game_id: secondGameId, quantity: 1 })
    });
    assert.equal(secondAddToCart.status, 201, JSON.stringify(secondAddToCart.body));

    const secondCheckout = await request(baseUrl, '/api/checkout', {
      method: 'POST',
      headers: auth(secondToken),
      body: JSON.stringify({ note: 'failed payment flow' })
    });
    assert.equal(secondCheckout.status, 201, JSON.stringify(secondCheckout.body));

    const secondPaymentCreate = await request(baseUrl, '/api/payments', {
      method: 'POST',
      headers: auth(secondToken),
      body: JSON.stringify({ order_id: secondCheckout.body.data.order_id, payment_method: 'BANK_TRANSFER' })
    });
    assert.equal(secondPaymentCreate.status, 201, JSON.stringify(secondPaymentCreate.body));

    const failedPayment = await request(baseUrl, `/api/payments/${secondPaymentCreate.body.data.id}/simulate-failed`, {
      method: 'POST',
      headers: auth(secondToken)
    });
    assert.equal(failedPayment.status, 200, JSON.stringify(failedPayment.body));
    assert.equal(failedPayment.body.data.payment.status, 'FAILED');
    assert.equal(failedPayment.body.data.order.payment_status, 'UNPAID');
    assert.equal(failedPayment.body.data.order.status, 'PENDING');

    const idor = await request(baseUrl, `/api/payments/order/${secondCheckout.body.data.order_id}`, { headers: auth(token) });
    assert.equal(idor.status, 404, JSON.stringify(idor.body));

    const otherCustomerKeyAccess = await request(baseUrl, `/api/orders/${secondCheckout.body.data.order_id}/keys`, { headers: auth(token) });
    assert.equal(otherCustomerKeyAccess.status, 404, JSON.stringify(otherCustomerKeyAccess.body));

    const myGameKeys = await request(baseUrl, '/api/my/game-keys', { headers: auth(token) });
    assert.equal(myGameKeys.status, 200, JSON.stringify(myGameKeys.body));
    assert.ok(Array.isArray(myGameKeys.body.data));

    const adminToken = await login(baseUrl, 'superadmin@gamehub.local');
    const adminPaymentList = await request(baseUrl, '/api/admin/payments', { headers: auth(adminToken) });
    assert.equal(adminPaymentList.status, 200, JSON.stringify(adminPaymentList.body));
    assert.ok(Array.isArray(adminPaymentList.body.data.items));

    console.log('Payment flow tests passed: create payment, IDOR guard, success, failed, double submit, and admin access.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
