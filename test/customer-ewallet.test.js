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

async function login(baseUrl, email, password = 'password123') {
  const res = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token;
}

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now();

  try {
    const emailA = `ewallet.a.${suffix}@gamehub.local`;
    const emailB = `ewallet.b.${suffix}@gamehub.local`;
    for (const [email, name] of [[emailA, 'Wallet A'], [emailB, 'Wallet B']]) {
      const reg = await request(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password: 'password123', phone: '08123456789' })
      });
      assert.equal(reg.status, 201);
    }

    const tokenA = await login(baseUrl, emailA);
    const tokenB = await login(baseUrl, emailB);
    const storeToken = await login(baseUrl, 'admin.nusantara@gamehub.local');

    assert.equal((await request(baseUrl, '/api/customer/ewallets')).status, 401);
    assert.equal((await request(baseUrl, '/api/customer/ewallets', { headers: auth(storeToken) })).status, 403);

    const badProv = await request(baseUrl, '/api/customer/ewallets/link', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ provider: 'UNKNOWN', account_number: '081234567890' })
    });
    assert.equal(badProv.status, 400);

    const badNum = await request(baseUrl, '/api/customer/ewallets/link', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ provider: 'DANA', account_number: '12345' })
    });
    assert.equal(badNum.status, 400);

    const linkDana = await request(baseUrl, '/api/customer/ewallets/link', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ provider: 'DANA', account_number: '+62 812-3456-7890', account_name: 'Arfandy' })
    });
    assert.equal(linkDana.status, 200, JSON.stringify(linkDana.body));
    assert.equal(linkDana.body.data.provider, 'DANA');
    assert.equal(linkDana.body.data.account_number, '081234567890');
    assert.equal(linkDana.body.data.status, 'CONNECTED');

    const linkOvo = await request(baseUrl, '/api/customer/ewallets/link', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ provider: 'OVO', account_number: '081987654321' })
    });
    assert.equal(linkOvo.status, 200, JSON.stringify(linkOvo.body));
    assert.equal(linkOvo.body.data.provider, 'OVO');

    const listA = await request(baseUrl, '/api/customer/ewallets', { headers: auth(tokenA) });
    assert.equal(listA.status, 200);
    assert.equal(listA.body.data.length, 2);

    const listB = await request(baseUrl, '/api/customer/ewallets', { headers: auth(tokenB) });
    assert.equal(listB.status, 200);
    assert.equal(listB.body.data.length, 0);

    const unlinkOther = await request(baseUrl, '/api/customer/ewallets/DANA', { method: 'DELETE', headers: auth(tokenB) });
    assert.equal(unlinkOther.status, 404);

    const unlinkOvo = await request(baseUrl, '/api/customer/ewallets/OVO', { method: 'DELETE', headers: auth(tokenA) });
    assert.equal(unlinkOvo.status, 200);

    const listAfter = await request(baseUrl, '/api/customer/ewallets', { headers: auth(tokenA) });
    assert.equal(listAfter.body.data.length, 1);
    assert.equal(listAfter.body.data[0].provider, 'DANA');

    console.log('Customer e-wallet tests passed: link DANA/OVO, normalize +62, validation, isolation, and unlink.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
