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

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now();

  try {
    // 1. Unauthenticated open-store must fail
    const unauth = await request(baseUrl, '/api/customer/open-store', {
      method: 'POST',
      body: JSON.stringify({ store_name: `Toko Unauth ${suffix}` })
    });
    assert.equal(unauth.status, 401);

    // 2. Register a customer, login, then open a store
    const custEmail = `seller.upgrade.${suffix}@gamehub.local`;
    const reg = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Calon Juragan', email: custEmail, password: 'password123', phone: '08123456789' })
    });
    assert.equal(reg.status, 201);

    const loginRes = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: custEmail, password: 'password123' })
    });
    assert.equal(loginRes.status, 200);
    const custToken = loginRes.body.token;

    const badStore = await request(baseUrl, '/api/customer/open-store', {
      method: 'POST',
      headers: auth(custToken),
      body: JSON.stringify({ store_name: 'ab' })
    });
    assert.equal(badStore.status, 400);

    const opened = await request(baseUrl, '/api/customer/open-store', {
      method: 'POST',
      headers: auth(custToken),
      body: JSON.stringify({ store_name: `Juragan Store ${suffix}`, address: 'Bandung' })
    });
    assert.equal(opened.status, 201, JSON.stringify(opened.body));
    assert.equal(opened.body.user.role, 'STORE_ADMIN');
    assert.ok(opened.body.token);
    assert.ok(opened.body.user.tenant?.id);

    const newStoreToken = opened.body.token;
    const myStore = await request(baseUrl, '/api/tenants/my-store', { headers: auth(newStoreToken) });
    assert.equal(myStore.status, 200, JSON.stringify(myStore.body));
    assert.equal(myStore.body.data.store_name, `Juragan Store ${suffix}`);

    // 3. Direct seller registration
    const directSeller = await request(baseUrl, '/api/auth/register-seller', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Direct Juragan',
        email: `direct.seller.${suffix}@gamehub.local`,
        password: 'password123',
        phone: '0812999888',
        store_name: `Direct Store ${suffix}`,
        address: 'Surabaya'
      })
    });
    assert.equal(directSeller.status, 201, JSON.stringify(directSeller.body));
    assert.equal(directSeller.body.user.role, 'STORE_ADMIN');
    assert.ok(directSeller.body.token);

    const myStoreDirect = await request(baseUrl, '/api/tenants/my-store', { headers: auth(directSeller.body.token) });
    assert.equal(myStoreDirect.status, 200);
    assert.equal(myStoreDirect.body.data.store_name, `Direct Store ${suffix}`);

    console.log('Seller onboarding tests passed: customer open-store, direct register-seller, JWT store isolation, and validation.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
