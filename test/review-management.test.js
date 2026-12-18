const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcrypt');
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

async function register(email, name) {
  const password = await bcrypt.hash('password123', 10);
  const [result] = await database.execute(
    "INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, 'CUSTOMER', 'ACTIVE')",
    [name, email, password]
  );
  return Number(result.insertId);
}

async function login(baseUrl, email) {
  const response = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'password123' })
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));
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
  const customerEmail = `review.customer.${suffix}@gamehub.local`;
  const otherEmail = `review.other.${suffix}@gamehub.local`;

  try {
    const customerId = await register(customerEmail, `Review Customer ${suffix}`);
    await register(otherEmail, `Review Other ${suffix}`);
    const [gameResult] = await database.execute(
      `INSERT INTO games (tenant_id, category_id, name, slug, description, platform, price, stock, status)
       VALUES (1, 1, ?, ?, 'Review test game', 'PC', 100000, 1, 'ACTIVE')`,
      [`Review Game ${suffix}`, `review-game-${suffix}`]
    );
    const gameId = Number(gameResult.insertId);
    const [keyResult] = await database.execute(
      "INSERT INTO game_keys (game_id, license_key, status, sold_at) VALUES (?, ?, 'SOLD', NOW())",
      [gameId, `REVIEW-KEY-${suffix}`]
    );
    const [orderResult] = await database.execute(
      "INSERT INTO orders (order_number, user_id, total_amount, status, payment_status) VALUES (?, ?, 100000, 'COMPLETED', 'PAID')",
      [`ORD-REVIEW-${suffix}`, customerId]
    );
    await database.execute(
      'INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES (?, 1, ?, ?, 1, 100000, 100000)',
      [orderResult.insertId, gameId, keyResult.insertId]
    );

    const customerToken = await login(baseUrl, customerEmail);
    const otherToken = await login(baseUrl, otherEmail);
    const create = await request(baseUrl, '/api/reviews', {
      method: 'POST',
      headers: auth(customerToken),
      body: JSON.stringify({ game_id: gameId, rating: 5, comment: 'Game sangat bagus.' })
    });
    assert.equal(create.status, 201, JSON.stringify(create.body));
    const reviewId = create.body.data.id;

    const duplicate = await request(baseUrl, '/api/reviews', {
      method: 'POST',
      headers: auth(customerToken),
      body: JSON.stringify({ game_id: gameId, rating: 4, comment: 'Duplikat.' })
    });
    assert.equal(duplicate.status, 409, JSON.stringify(duplicate.body));

    const pendingPublic = await request(baseUrl, `/api/games/${gameId}/reviews`);
    assert.equal(pendingPublic.status, 200, JSON.stringify(pendingPublic.body));
    assert.equal(pendingPublic.body.data.length, 0, JSON.stringify(pendingPublic.body));

    const unauthorizedCreate = await request(baseUrl, '/api/reviews', {
      method: 'POST',
      headers: auth(otherToken),
      body: JSON.stringify({ game_id: gameId, rating: 5, comment: 'Tidak membeli.' })
    });
    assert.equal(unauthorizedCreate.status, 403, JSON.stringify(unauthorizedCreate.body));

    const adminToken = await login(baseUrl, 'superadmin@gamehub.local');
    const approve = await request(baseUrl, `/api/admin/reviews/${reviewId}/approve`, { method: 'PATCH', headers: auth(adminToken) });
    assert.equal(approve.status, 200, JSON.stringify(approve.body));

    const publicReviews = await request(baseUrl, `/api/games/${gameId}/reviews?sort=highest`);
    assert.equal(publicReviews.body.data.length, 1, JSON.stringify(publicReviews.body));
    assert.equal(publicReviews.body.data[0].verified_purchase, true, JSON.stringify(publicReviews.body));
    assert.equal(publicReviews.body.data[0].reviewer_name, `Review Customer ${suffix}`);

    const rating = await request(baseUrl, `/api/games/${gameId}/rating`);
    assert.deepEqual(rating.body.data, { average_rating: 5, total_reviews: 1, rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 } });

    const otherUpdate = await request(baseUrl, `/api/reviews/${reviewId}`, {
      method: 'PUT', headers: auth(otherToken), body: JSON.stringify({ rating: 1, comment: 'IDOR' })
    });
    assert.equal(otherUpdate.status, 404, JSON.stringify(otherUpdate.body));

    const storeReviews = await request(baseUrl, `/api/store/reviews?game_id=${gameId}`, { headers: auth(await login(baseUrl, 'admin.nusantara@gamehub.local')) });
    assert.equal(storeReviews.status, 200, JSON.stringify(storeReviews.body));
    assert.equal(storeReviews.body.data.length, 1, JSON.stringify(storeReviews.body));

    const otherStoreReviews = await request(baseUrl, `/api/store/reviews?game_id=${gameId}`, { headers: auth(await login(baseUrl, 'admin.digital@gamehub.local')) });
    assert.equal(otherStoreReviews.status, 200, JSON.stringify(otherStoreReviews.body));
    assert.equal(otherStoreReviews.body.data.length, 0, JSON.stringify(otherStoreReviews.body));

    console.log('Review management tests passed: verified purchase, moderation, aggregation, duplicate guard, IDOR, and tenant isolation.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
