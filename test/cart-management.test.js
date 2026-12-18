const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcrypt');

const app = require('../backend/app');
const database = require('../backend/config/database');

async function request(baseUrl, path, options = {}) { const response = await fetch(`${baseUrl}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } }); return { status: response.status, body: await response.json().catch(() => ({})) }; }
async function login(baseUrl, email) { const response = await request(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'password123' }) }); assert.equal(response.status, 200); return response.body.token; }
function auth(token) { return { Authorization: `Bearer ${token}` }; }

async function run() {
  const server = http.createServer(app); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now(); const customerA = `cart-a-${suffix}@gamehub.local`; const customerB = `cart-b-${suffix}@gamehub.local`; let userIds = [];
  try {
    const hash = await bcrypt.hash('password123', 10);
    const [created] = await database.execute(`INSERT INTO users (name, email, password, role, status) VALUES ('Cart A', ?, ?, 'CUSTOMER', 'ACTIVE'), ('Cart B', ?, ?, 'CUSTOMER', 'ACTIVE')`, [customerA, hash, customerB, hash]);
    userIds = [created.insertId, created.insertId + 1];
    const tokenA = await login(baseUrl, customerA); const tokenB = await login(baseUrl, customerB);

    const empty = await request(baseUrl, '/api/cart', { headers: auth(tokenA) });
    assert.equal(empty.status, 200); assert.equal(empty.body.data.items.length, 0); assert.equal(empty.body.data.summary.total, 0);

    const addA = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ user_id: 999, cart_id: 999, tenant_id: 999, game_id: 1, quantity: 1, price: 1, subtotal: 1 }) });
    assert.equal(addA.status, 201);
    const duplicate = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 1, quantity: 1 }) });
    assert.equal(duplicate.status, 201);
    const addB = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 4, quantity: 1 }) });
    assert.equal(addB.status, 201);

    const cart = await request(baseUrl, '/api/cart', { headers: auth(tokenA) });
    assert.equal(cart.status, 200); assert.equal(cart.body.data.items.length, 2); assert.equal(cart.body.data.summary.total_items, 3); assert.equal(new Set(cart.body.data.items.map(item => item.tenant_id)).size, 2);
    const first = cart.body.data.items.find(item => item.game_id === 1); assert.equal(first.quantity, 2); assert.notEqual(first.unit_price, 1); assert.ok(first.store_name); assert.equal(first.price_changed, false);

    const count = await request(baseUrl, '/api/cart/count', { headers: auth(tokenA) }); assert.equal(count.status, 200); assert.equal(count.body.data.total_items, 3);
    const tooMuch = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 1, quantity: 999999, stock: 999999 }) }); assert.equal(tooMuch.status, 409);
    const invalidQuantity = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenA), body: JSON.stringify({ game_id: 1, quantity: '1.5' }) }); assert.equal(invalidQuantity.status, 400);

    const updated = await request(baseUrl, `/api/cart/items/${first.id}`, { method: 'PUT', headers: auth(tokenA), body: JSON.stringify({ quantity: 1, price: 1, tenant_id: 999 }) }); assert.equal(updated.status, 200);
    const updateMissing = await request(baseUrl, '/api/cart/items/999999', { method: 'PUT', headers: auth(tokenB), body: JSON.stringify({ quantity: 1 }) }); assert.equal(updateMissing.status, 404);

    const customerBItem = await request(baseUrl, '/api/cart/items', { method: 'POST', headers: auth(tokenB), body: JSON.stringify({ game_id: 1, quantity: 1 }) }); assert.equal(customerBItem.status, 201);
    const cartB = await request(baseUrl, '/api/cart', { headers: auth(tokenB) }); const itemB = cartB.body.data.items[0];
    const crossUpdate = await request(baseUrl, `/api/cart/items/${itemB.id}`, { method: 'PUT', headers: auth(tokenA), body: JSON.stringify({ quantity: 2 }) }); assert.equal(crossUpdate.status, 404);
    const crossDelete = await request(baseUrl, `/api/cart/items/${itemB.id}`, { method: 'DELETE', headers: auth(tokenA) }); assert.equal(crossDelete.status, 404);

    const storeAdmin = await login(baseUrl, 'admin.nusantara@gamehub.local'); assert.equal((await request(baseUrl, '/api/cart', { headers: auth(storeAdmin) })).status, 403); assert.equal((await request(baseUrl, '/api/cart')).status, 401);
    assert.equal((await request(baseUrl, '/api/cart/items/abc', { method: 'DELETE', headers: auth(tokenA) })).status, 400);

    assert.equal((await request(baseUrl, '/api/cart', { method: 'DELETE', headers: auth(tokenA) })).status, 200);
    const afterClear = await request(baseUrl, '/api/cart', { headers: auth(tokenA) }); assert.equal(afterClear.body.data.items.length, 0);
    console.log('Cart tests passed: multi-tenant cart, price/stock validation, ownership, IDOR, count, update, delete, and clear.');
  } finally {
    if (userIds.length) await database.execute('DELETE FROM users WHERE id IN (?, ?)', userIds).catch(() => {});
    await new Promise(resolve => server.close(resolve)); await database.end();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
