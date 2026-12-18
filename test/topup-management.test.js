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
  const result = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  return result.body.token;
}

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = Date.now();

  try {
    const publicGames = await request(baseUrl, '/api/public/topup/games');
    assert.equal(publicGames.status, 200, JSON.stringify(publicGames.body));
    assert.ok(publicGames.body.data.some((g) => g.slug === 'mobile-legends'));

    const mlDetail = await request(baseUrl, '/api/public/topup/games/mobile-legends');
    assert.equal(mlDetail.status, 200, JSON.stringify(mlDetail.body));
    assert.equal(mlDetail.body.data.game.requires_server, true);
    assert.ok(mlDetail.body.data.packages.length >= 1);
    const tenant1Pkg = mlDetail.body.data.packages.find((p) => p.tenant_id === 1);
    assert.ok(tenant1Pkg, 'Harus ada paket dari tenant 1');

    const giDetail = await request(baseUrl, '/api/public/topup/games/genshin-impact');
    assert.equal(giDetail.status, 200);
    const giPkg = giDetail.body.data.packages[0];
    assert.ok(giPkg);

    const customerAEmail = `topup.a.${suffix}@gamehub.local`;
    const customerBEmail = `topup.b.${suffix}@gamehub.local`;
    for (const [email, name] of [[customerAEmail, 'TopUp Customer A'], [customerBEmail, 'TopUp Customer B']]) {
      const reg = await request(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password: 'password123', phone: '081234567890' })
      });
      assert.equal(reg.status, 201, JSON.stringify(reg.body));
    }

    const tokenA = await login(baseUrl, customerAEmail);
    const tokenB = await login(baseUrl, customerBEmail);
    const store1Token = await login(baseUrl, 'admin.nusantara@gamehub.local');
    const store2Token = await login(baseUrl, 'admin.digital@gamehub.local');
    const superToken = await login(baseUrl, 'superadmin@gamehub.local');

    assert.equal((await request(baseUrl, '/api/topup/orders', { method: 'POST', body: JSON.stringify({ package_id: tenant1Pkg.id, game_user_id: '123', server_id: '456', payment_method: 'QRIS' }) })).status, 401);
    assert.equal((await request(baseUrl, '/api/topup/orders', { method: 'POST', headers: auth(store1Token), body: JSON.stringify({ package_id: tenant1Pkg.id, game_user_id: '123', server_id: '456', payment_method: 'QRIS' }) })).status, 403);

    const missingServer = await request(baseUrl, '/api/topup/orders', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ package_id: tenant1Pkg.id, game_user_id: '987654321', payment_method: 'QRIS' })
    });
    assert.equal(missingServer.status, 400, JSON.stringify(missingServer.body));

    const badServerOption = await request(baseUrl, '/api/topup/orders', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ package_id: giPkg.id, game_user_id: '800001234', server_id: 'Mars', payment_method: 'QRIS' })
    });
    assert.equal(badServerOption.status, 400, JSON.stringify(badServerOption.body));

    const badChannel = await request(baseUrl, '/api/topup/orders', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ package_id: tenant1Pkg.id, game_user_id: '987654321', server_id: '2001', payment_method: 'BANK_TRANSFER', payment_channel: 'INVALID' })
    });
    assert.equal(badChannel.status, 400, JSON.stringify(badChannel.body));

    const created = await request(baseUrl, '/api/topup/orders', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({
        package_id: tenant1Pkg.id,
        game_user_id: '987654321',
        server_id: '2001',
        nickname_note: 'TesterML',
        payment_method: 'BANK_TRANSFER',
        payment_channel: 'BCA',
        amount: 1,
        tenant_id: 999,
        user_id: 1,
        status: 'COMPLETED',
        payment_status: 'PAID'
      })
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const order = created.body.data;
    assert.ok(order.order_number.startsWith('TOP-'));
    assert.equal(order.amount, tenant1Pkg.final_price);
    assert.equal(order.tenant_id, 1);
    assert.equal(order.status, 'PENDING');
    assert.equal(order.payment_status, 'UNPAID');

    assert.equal((await request(baseUrl, `/api/topup/orders/${order.id}`, { headers: auth(tokenB) })).status, 404);
    assert.equal((await request(baseUrl, `/api/topup/orders/${order.id}/confirm-submitted`, { method: 'POST', headers: auth(tokenB) })).status, 404);

    const confirmed = await request(baseUrl, `/api/topup/orders/${order.id}/confirm-submitted`, { method: 'POST', headers: auth(tokenA) });
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));

    const myOrders = await request(baseUrl, '/api/topup/orders/my', { headers: auth(tokenA) });
    assert.equal(myOrders.status, 200);
    assert.ok(myOrders.body.data.some((row) => row.id === order.id && row.customer_confirmed_at));

    assert.equal((await request(baseUrl, `/api/store/topup/orders/${order.id}`, { headers: auth(store2Token) })).status, 404);
    assert.equal((await request(baseUrl, `/api/store/topup/orders/${order.id}/approve`, { method: 'POST', headers: auth(store2Token), body: JSON.stringify({ tenant_id: 1 }) })).status, 404);

    const approved = await request(baseUrl, `/api/store/topup/orders/${order.id}/approve`, {
      method: 'POST',
      headers: auth(store1Token),
      body: JSON.stringify({ delivery_ref: `DELIV-${suffix}` })
    });
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.equal(approved.body.data.status, 'COMPLETED');
    assert.equal(approved.body.data.payment_status, 'PAID');
    assert.equal(approved.body.data.delivery_ref, `DELIV-${suffix}`);

    assert.equal((await request(baseUrl, `/api/store/topup/orders/${order.id}/approve`, { method: 'POST', headers: auth(store1Token) })).status, 409);

    const custNotifs = await request(baseUrl, '/api/notifications', { headers: auth(tokenA) });
    assert.ok(custNotifs.body.data.some((n) => n.type === 'TOPUP_COMPLETED' && n.reference_id === order.id));

    const order2 = await request(baseUrl, '/api/topup/orders', {
      method: 'POST',
      headers: auth(tokenA),
      body: JSON.stringify({ package_id: tenant1Pkg.id, game_user_id: '555666', server_id: '1010', payment_method: 'E_WALLET', payment_channel: 'GoPay' })
    });
    assert.equal(order2.status, 201);
    const rejected = await request(baseUrl, `/api/store/topup/orders/${order2.body.data.id}/reject`, {
      method: 'POST',
      headers: auth(store1Token)
    });
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    assert.equal(rejected.body.data.status, 'FAILED');
    assert.equal(rejected.body.data.payment_status, 'FAILED');

    const newPkg = await request(baseUrl, '/api/store/topup/packages', {
      method: 'POST',
      headers: auth(store1Token),
      body: JSON.stringify({
        tenant_id: 2,
        topup_game_id: 1,
        package_name: `500 Diamonds Test ${suffix}`,
        nominal_amount: 500,
        price: 125000,
        discount: 10,
        process_time: 'Instan 1 Menit',
        status: 'ACTIVE'
      })
    });
    assert.equal(newPkg.status, 201, JSON.stringify(newPkg.body));
    assert.equal(newPkg.body.data.tenant_id, 1);
    assert.equal(newPkg.body.data.final_price, 112500);

    assert.equal((await request(baseUrl, `/api/store/topup/packages/${newPkg.body.data.id}`, {
      method: 'PUT',
      headers: auth(store2Token),
      body: JSON.stringify({ package_name: 'Hacked' })
    })).status, 404);
    assert.equal((await request(baseUrl, `/api/store/topup/packages/${newPkg.body.data.id}`, {
      method: 'DELETE',
      headers: auth(store2Token)
    })).status, 404);

    const updatedPkg = await request(baseUrl, `/api/store/topup/packages/${newPkg.body.data.id}`, {
      method: 'PUT',
      headers: auth(store1Token),
      body: JSON.stringify({ price: 130000, discount: 0 })
    });
    assert.equal(updatedPkg.status, 200, JSON.stringify(updatedPkg.body));
    assert.equal(updatedPkg.body.data.final_price, 130000);

    assert.equal((await request(baseUrl, `/api/store/topup/packages/${newPkg.body.data.id}`, {
      method: 'DELETE',
      headers: auth(store1Token)
    })).status, 200);

    assert.equal((await request(baseUrl, '/api/admin/topup/orders', { headers: auth(superToken) })).status, 200);
    assert.equal((await request(baseUrl, '/api/admin/topup/orders', { headers: auth(tokenA) })).status, 403);
    assert.equal((await request(baseUrl, '/api/admin/topup/orders', { headers: auth(store1Token) })).status, 403);

    console.log('Top Up Game tests passed: public catalog, server pricing, IDOR guard, store package CRUD, tenant isolation, approve/reject, notifications, and admin visibility.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
