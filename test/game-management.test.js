const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../backend/app');
const database = require('../backend/config/database');

const credentials = {
  superadmin: ['superadmin@gamehub.local', 'password123'],
  adminA: ['admin.nusantara@gamehub.local', 'password123'],
  adminB: ['admin.digital@gamehub.local', 'password123'],
  customer: ['customer@gamehub.local', 'password123']
};

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}
async function login(baseUrl, [email, password]) { const result = await request(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); assert.equal(result.status, 200); return result.body.token; }
function auth(token) { return { Authorization: `Bearer ${token}` }; }
function gamePayload(overrides = {}) { return { tenant_id: 2, category_id: 1, name: `Stage Nine Game ${Date.now()}`, description: 'Game test', developer: 'Test Dev', publisher: 'Test Pub', platform: 'PC', release_date: '2026-01-01', price: 100000, discount: 10, stock: 5, image: 'https://example.com/game.jpg', status: 'ACTIVE', ...overrides }; }

async function run() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let superadminGameId;
  let adminGameId;
  let inactiveCategoryId;
  try {
    const tokens = {
      superadmin: await login(baseUrl, credentials.superadmin),
      adminA: await login(baseUrl, credentials.adminA),
      adminB: await login(baseUrl, credentials.adminB),
      customer: await login(baseUrl, credentials.customer)
    };

    const allGames = await request(baseUrl, '/api/games?page=1&limit=20', { headers: auth(tokens.superadmin) });
    assert.equal(allGames.status, 200);
    assert.equal(allGames.body.pagination.total, 9);
    assert.ok(allGames.body.data.every(game => !Object.hasOwn(game, 'password')));

    const ownA = await request(baseUrl, '/api/games/my-store?tenant_id=2', { headers: auth(tokens.adminA) });
    assert.equal(ownA.status, 200);
    assert.ok(ownA.body.data.every(game => game.tenant_id === 1));

    const crossDetail = await request(baseUrl, '/api/games/4', { headers: auth(tokens.adminA) });
    assert.equal(crossDetail.status, 404);
    for (const [method, path] of [['PUT', '/api/games/4'], ['PATCH', '/api/games/4/status'], ['DELETE', '/api/games/4']]) {
      const response = await request(baseUrl, path, { method, headers: auth(tokens.adminA), body: JSON.stringify(method === 'PUT' ? gamePayload({ name: 'IDOR' }) : method === 'PATCH' ? { status: 'INACTIVE' } : {}) });
      assert.equal(response.status, 404, `${method} game tenant lain harus ditolak`);
    }

    const switching = await request(baseUrl, '/api/games', { method: 'POST', headers: auth(tokens.adminA), body: JSON.stringify(gamePayload({ name: `Tenant Switch ${Date.now()}` })) });
    assert.equal(switching.status, 201);
    adminGameId = switching.body.data.id;
    assert.equal(switching.body.data.tenant_id, 1);

    const invalidNumbers = await request(baseUrl, '/api/games', { method: 'POST', headers: auth(tokens.adminA), body: JSON.stringify(gamePayload({ price: -1 })) });
    assert.equal(invalidNumbers.status, 400);
    const massAssignment = await request(baseUrl, `/api/games/${adminGameId}`, { method: 'PUT', headers: auth(tokens.adminA), body: JSON.stringify(gamePayload({ id: 9999, tenant_id: 2, created_at: '2000-01-01', updated_at: '2000-01-01', name: 'Still Tenant One' })) });
    assert.equal(massAssignment.status, 200);
    assert.equal(massAssignment.body.data.tenant_id, 1);

    const publicGames = await request(baseUrl, '/api/public/games?page=1&limit=20');
    assert.equal(publicGames.status, 200);
    assert.ok(publicGames.body.data.every(game => game.status === 'ACTIVE'));
    assert.ok(publicGames.body.data.every(game => game.store_name));
    const publicDetail = await request(baseUrl, '/api/public/games/1');
    assert.equal(publicDetail.status, 200);

    const inactiveCategory = await request(baseUrl, '/api/categories', { headers: auth(tokens.superadmin) });
    const unused = inactiveCategory.body.data.find(category => category.total_games === 0);
    assert.ok(unused);
    inactiveCategoryId = unused.id;
    await request(baseUrl, `/api/categories/${inactiveCategoryId}/status`, { method: 'PATCH', headers: auth(tokens.superadmin), body: JSON.stringify({ status: 'INACTIVE' }) });
    const inactiveCategoryGame = await request(baseUrl, '/api/games', { method: 'POST', headers: auth(tokens.superadmin), body: JSON.stringify(gamePayload({ tenant_id: 1, category_id: inactiveCategoryId })) });
    assert.equal(inactiveCategoryGame.status, 400);
    await request(baseUrl, `/api/categories/${inactiveCategoryId}/status`, { method: 'PATCH', headers: auth(tokens.superadmin), body: JSON.stringify({ status: 'ACTIVE' }) });

    const superadminCreate = await request(baseUrl, '/api/games', { method: 'POST', headers: auth(tokens.superadmin), body: JSON.stringify(gamePayload({ tenant_id: 2, name: `Superadmin Game ${Date.now()}` })) });
    assert.equal(superadminCreate.status, 201);
    superadminGameId = superadminCreate.body.data.id;
    assert.equal(superadminCreate.body.data.tenant_id, 2);
    assert.equal((await request(baseUrl, `/api/games/${superadminGameId}/status`, { method: 'PATCH', headers: auth(tokens.superadmin), body: JSON.stringify({ status: 'DRAFT' }) })).status, 200);
    assert.equal((await request(baseUrl, `/api/games/${superadminGameId}`, { method: 'DELETE', headers: auth(tokens.superadmin) })).status, 200);
    superadminGameId = null;

    for (const token of [tokens.customer]) {
      for (const [method, path] of [['POST', '/api/games'], ['PUT', '/api/games/1'], ['PATCH', '/api/games/1/status'], ['DELETE', '/api/games/1']]) {
        const response = await request(baseUrl, path, { method, headers: auth(token), body: JSON.stringify(method === 'POST' ? gamePayload() : method === 'PUT' ? gamePayload() : { status: 'INACTIVE' }) });
        assert.equal(response.status, 403);
      }
    }
    assert.equal((await request(baseUrl, '/api/games', { headers: auth(tokens.adminB) })).status, 403);
    assert.equal((await request(baseUrl, '/api/public/games?search=%27%20OR%201%3D1%20--')).status, 200);
    console.log('Game tests passed: CRUD, public catalog, validation, tenant ownership, IDOR, and injection safety.');
  } finally {
    if (adminGameId) await database.execute('DELETE FROM games WHERE id = ?', [adminGameId]).catch(() => {});
    if (superadminGameId) await database.execute('DELETE FROM games WHERE id = ?', [superadminGameId]).catch(() => {});
    if (inactiveCategoryId) await database.execute("UPDATE categories SET status = 'ACTIVE' WHERE id = ?", [inactiveCategoryId]).catch(() => {});
    await new Promise(resolve => server.close(resolve));
    await database.end();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
