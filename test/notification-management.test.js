const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../backend/app');
const database = require('../backend/config/database');

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}
function auth(token) { return { Authorization: `Bearer ${token}` }; }
async function register(baseUrl, email, name) { const result = await request(baseUrl, '/api/auth/register', { method:'POST', body:JSON.stringify({ name, email, password:'password123', phone:'081234567890' }) }); assert.equal(result.status, 201, JSON.stringify(result.body)); }
async function login(baseUrl, email) { const result = await request(baseUrl, '/api/auth/login', { method:'POST', body:JSON.stringify({ email, password:'password123' }) }); assert.equal(result.status, 200, JSON.stringify(result.body)); return result.body.token; }

async function createGameFixture(suffix, name) {
  const [game] = await database.execute("INSERT INTO games (tenant_id, category_id, name, slug, description, platform, price, stock, status) VALUES (1, 1, ?, ?, 'Notification fixture', 'PC', 120000, 1, 'ACTIVE')", [name, name.toLowerCase().replace(/[^a-z0-9]+/g, '-')]);
  const [key] = await database.execute("INSERT INTO game_keys (game_id, license_key, status) VALUES (?, ?, 'AVAILABLE')", [game.insertId, `NOTIF-${suffix}-${game.insertId}`]);
  return { gameId: Number(game.insertId), keyId: Number(key.insertId) };
}

async function addToCart(baseUrl, token, gameId) { const result = await request(baseUrl, '/api/cart/items', { method:'POST', headers:auth(token), body:JSON.stringify({ game_id:gameId, quantity:1 }) }); assert.equal(result.status, 201, JSON.stringify(result.body)); }
async function checkout(baseUrl, token) { const result = await request(baseUrl, '/api/checkout', { method:'POST', headers:auth(token), body:JSON.stringify({}) }); assert.equal(result.status, 201, JSON.stringify(result.body)); return result.body.data; }

async function run() {
  const server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`; const suffix = Date.now();
  const customerEmail = `notification.customer.${suffix}@gamehub.local`; const otherEmail = `notification.other.${suffix}@gamehub.local`;
  try {
    await register(baseUrl, customerEmail, `Notification Customer ${suffix}`); await register(baseUrl, otherEmail, `Notification Other ${suffix}`);
    const customerToken = await login(baseUrl, customerEmail); const otherToken = await login(baseUrl, otherEmail);
    const customerId = Number((await database.execute('SELECT id FROM users WHERE email = ?', [customerEmail]))[0][0].id);
    const game = await createGameFixture(suffix, `Notification Game ${suffix}`);

    await addToCart(baseUrl, customerToken, game.gameId);
    const order = await checkout(baseUrl, customerToken);
    const created = await request(baseUrl, '/api/notifications', { headers: auth(customerToken) });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.ok(created.body.data.some((item) => item.type === 'ORDER_CREATED'), JSON.stringify(created.body));
    assert.equal(created.body.data.some((item) => item.message.includes('NOTIF-')), false, JSON.stringify(created.body));

    const storeToken = await login(baseUrl, 'admin.nusantara@gamehub.local'); const superToken = await login(baseUrl, 'superadmin@gamehub.local');
    const storeNotifications = await request(baseUrl, '/api/notifications', { headers: auth(storeToken) });
    assert.ok(storeNotifications.body.data.some((item) => item.reference_id === order.order_id), JSON.stringify(storeNotifications.body));
    const superNotifications = await request(baseUrl, '/api/notifications', { headers: auth(superToken) });
    assert.ok(superNotifications.body.data.some((item) => item.type === 'SYSTEM' && item.reference_id === order.order_id), JSON.stringify(superNotifications.body));

    const payment = await request(baseUrl, '/api/payments', { method:'POST', headers:auth(customerToken), body:JSON.stringify({ order_id:order.order_id, payment_method:'QRIS' }) });
    assert.equal(payment.status, 201, JSON.stringify(payment.body));
    const success = await request(baseUrl, `/api/payments/${payment.body.data.id}/simulate-success`, { method:'POST', headers:auth(customerToken) });
    assert.equal(success.status, 200, JSON.stringify(success.body));
    const afterSuccess = await request(baseUrl, '/api/notifications', { headers:auth(customerToken) });
    for (const type of ['PAYMENT_SUCCESS', 'GAME_KEY_AVAILABLE', 'ORDER_COMPLETED']) assert.ok(afterSuccess.body.data.some((item) => item.type === type && item.reference_id === order.order_id), `${type}: ${JSON.stringify(afterSuccess.body)}`);

    const unread = await request(baseUrl, '/api/notifications/unread-count', { headers:auth(customerToken) }); assert.ok(unread.body.data.count >= 4, JSON.stringify(unread.body));
    const notificationId = afterSuccess.body.data[0].id;
    const markRead = await request(baseUrl, `/api/notifications/${notificationId}/read`, { method:'PATCH', headers:auth(customerToken) }); assert.equal(markRead.status, 200, JSON.stringify(markRead.body));
    const idorRead = await request(baseUrl, `/api/notifications/${notificationId}/read`, { method:'PATCH', headers:auth(otherToken) }); assert.equal(idorRead.status, 404, JSON.stringify(idorRead.body));
    const allRead = await request(baseUrl, '/api/notifications/read-all', { method:'PATCH', headers:auth(customerToken) }); assert.equal(allRead.status, 200, JSON.stringify(allRead.body));
    const countAfterRead = await request(baseUrl, '/api/notifications/unread-count', { headers:auth(customerToken) }); assert.equal(countAfterRead.body.data.count, 0, JSON.stringify(countAfterRead.body));
    const idorDelete = await request(baseUrl, `/api/notifications/${notificationId}`, { method:'DELETE', headers:auth(otherToken) }); assert.equal(idorDelete.status, 404, JSON.stringify(idorDelete.body));
    const deleted = await request(baseUrl, `/api/notifications/${notificationId}`, { method:'DELETE', headers:auth(customerToken) }); assert.equal(deleted.status, 200, JSON.stringify(deleted.body));

    const review = await request(baseUrl, '/api/reviews', { method:'POST', headers:auth(customerToken), body:JSON.stringify({ game_id:game.gameId, rating:5, comment:'Notification review' }) });
    assert.equal(review.status, 201, JSON.stringify(review.body));
    const approve = await request(baseUrl, `/api/admin/reviews/${review.body.data.id}/approve`, { method:'PATCH', headers:auth(superToken) }); assert.equal(approve.status, 200, JSON.stringify(approve.body));
    const afterReview = await request(baseUrl, '/api/notifications', { headers:auth(customerToken) }); assert.ok(afterReview.body.data.some((item) => item.type === 'REVIEW_APPROVED'), JSON.stringify(afterReview.body));

    await addToCart(baseUrl, customerToken, (await createGameFixture(`${suffix}-failed`, `Notification Failed Game ${suffix}`)).gameId);
    const failedOrder = await checkout(baseUrl, customerToken);
    const failedPayment = await request(baseUrl, '/api/payments', { method:'POST', headers:auth(customerToken), body:JSON.stringify({ order_id:failedOrder.order_id, payment_method:'QRIS' }) });
    await request(baseUrl, `/api/payments/${failedPayment.body.data.id}/simulate-failed`, { method:'POST', headers:auth(customerToken) });
    const afterFailed = await request(baseUrl, '/api/notifications', { headers:auth(customerToken) }); assert.ok(afterFailed.body.data.some((item) => item.type === 'PAYMENT_FAILED' && item.reference_id === failedOrder.order_id), JSON.stringify(afterFailed.body));

    const activity = await request(baseUrl, '/api/admin/activity-logs', { headers:auth(superToken) }); assert.equal(activity.status, 200, JSON.stringify(activity.body)); assert.ok(activity.body.data.some((item) => item.action === 'PAYMENT_SUCCESS'), JSON.stringify(activity.body));
    const manipulated = await request(baseUrl, '/api/notifications?user_id=1', { headers:auth(otherToken) }); assert.equal(manipulated.status, 200, JSON.stringify(manipulated.body)); assert.equal(manipulated.body.data.some((item) => item.user_id), false, JSON.stringify(manipulated.body));
    const injection = await request(baseUrl, "/api/notifications?unread_only=' OR 1=1 --", { headers:auth(otherToken) }); assert.equal(injection.status, 200, JSON.stringify(injection.body));

    console.log('Notification tests passed: event creation, role isolation, unread/read/delete, review events, payment failure, IDOR, user_id manipulation, and injection validation.');
  } finally { await new Promise((resolve) => server.close(resolve)); await database.end(); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
