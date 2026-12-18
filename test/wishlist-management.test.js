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

async function register(baseUrl, email, name) {
  const response = await request(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password: 'password123', phone: '081234567890' })
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
}

async function login(baseUrl, email) {
  const response = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'password123' })
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body.token;
}

function auth(token) { return { Authorization: `Bearer ${token}` }; }

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now();
  const customerA = `wishlist.a.${suffix}@gamehub.local`;
  const customerB = `wishlist.b.${suffix}@gamehub.local`;

  try {
    await register(baseUrl, customerA, `Wishlist A ${suffix}`);
    await register(baseUrl, customerB, `Wishlist B ${suffix}`);
    const tokenA = await login(baseUrl, customerA);
    const tokenB = await login(baseUrl, customerB);

    const add = await request(baseUrl, '/api/wishlist', {
      method: 'POST', headers: auth(tokenA),
      body: JSON.stringify({ user_id: 999999, tenant_id: 999999, game_id: 1 })
    });
    assert.equal(add.status, 201, JSON.stringify(add.body));

    const duplicate = await request(baseUrl, '/api/wishlist', {
      method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 1 })
    });
    assert.equal(duplicate.status, 409, JSON.stringify(duplicate.body));

    const list = await request(baseUrl, '/api/wishlist?limit=12&sort=name_asc', { headers: auth(tokenA) });
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.equal(list.body.data.length, 1, JSON.stringify(list.body));
    assert.equal(list.body.data[0].game_name, 'Minecraft', JSON.stringify(list.body));

    const check = await request(baseUrl, '/api/wishlist/check/1', { headers: auth(tokenA) });
    assert.equal(check.body.data.is_wishlisted, true, JSON.stringify(check.body));
    const count = await request(baseUrl, '/api/wishlist/count', { headers: auth(tokenA) });
    assert.equal(count.body.data.count, 1, JSON.stringify(count.body));

    const listB = await request(baseUrl, '/api/wishlist', { headers: auth(tokenB) });
    assert.equal(listB.body.data.length, 0, JSON.stringify(listB.body));
    const removeB = await request(baseUrl, '/api/wishlist/1', { method: 'DELETE', headers: auth(tokenB) });
    assert.equal(removeB.status, 404, JSON.stringify(removeB.body));

    const injection = await request(baseUrl, "/api/wishlist?search='%20OR%201=1%20--", { headers: auth(tokenA) });
    assert.equal(injection.status, 200, JSON.stringify(injection.body));
    assert.equal(injection.body.data.length, 0, JSON.stringify(injection.body));
    const malformedId = await request(baseUrl, '/api/wishlist/1%20OR%201=1', { method: 'DELETE', headers: auth(tokenA) });
    assert.equal(malformedId.status, 400, JSON.stringify(malformedId.body));

    const adminToken = await login(baseUrl, 'admin.nusantara@gamehub.local');
    const adminAccess = await request(baseUrl, '/api/wishlist', { headers: auth(adminToken) });
    assert.equal(adminAccess.status, 403, JSON.stringify(adminAccess.body));
    const superadminToken = await login(baseUrl, 'superadmin@gamehub.local');
    const superadminAccess = await request(baseUrl, '/api/wishlist', { headers: auth(superadminToken) });
    assert.equal(superadminAccess.status, 403, JSON.stringify(superadminAccess.body));

    const concurrent = await Promise.all([
      request(baseUrl, '/api/wishlist', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 2 }) }),
      request(baseUrl, '/api/wishlist', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 2 }) })
    ]);
    assert.deepEqual(concurrent.map((result) => result.status).sort(), [201, 409], JSON.stringify(concurrent));

    await database.execute("UPDATE games SET status = 'INACTIVE' WHERE id = 2");
    const inactive = await request(baseUrl, '/api/wishlist?filter=unavailable', { headers: auth(tokenA) });
    assert.equal(inactive.status, 200, JSON.stringify(inactive.body));
    assert.ok(inactive.body.data.some((game) => game.game_id === 2), JSON.stringify(inactive.body));
    await database.execute("UPDATE games SET status = 'ACTIVE' WHERE id = 2");

    const [key] = await database.execute("INSERT INTO game_keys (game_id, license_key, status, sold_at) VALUES (1, ?, 'SOLD', NOW())", [`WISHLIST-OWNED-${suffix}`]);
    const [order] = await database.execute("INSERT INTO orders (order_number, user_id, total_amount, status, payment_status) VALUES (?, (SELECT id FROM users WHERE email = ?), 249000, 'COMPLETED', 'PAID')", [`WISHLIST-OWNED-${suffix}`, customerA]);
    await database.execute('INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, 1, 1, ?, 1, 249000, 249000)', [order.insertId, key.insertId]);
    const owned = await request(baseUrl, '/api/wishlist?filter=owned', { headers: auth(tokenA) });
    assert.equal(owned.status, 200, JSON.stringify(owned.body));
    assert.ok(owned.body.data.some((game) => game.game_id === 1 && game.owned), JSON.stringify(owned.body));

    const addToCart = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 2, quantity: 1 }) });
    assert.equal(addToCart.status, 201, JSON.stringify(addToCart.body));

    const removeA = await request(baseUrl, '/api/wishlist/1', { method: 'DELETE', headers: auth(tokenA) });
    assert.equal(removeA.status, 200, JSON.stringify(removeA.body));
    const afterRemove = await request(baseUrl, '/api/wishlist/check/1', { headers: auth(tokenA) });
    assert.equal(afterRemove.body.data.is_wishlisted, false, JSON.stringify(afterRemove.body));

    console.log('Wishlist tests passed: add, duplicate, persistence, count, check, remove, JWT ownership, role denial, and injection validation.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
