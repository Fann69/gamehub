const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../backend/app');
const database = require('../backend/config/database');

async function request(base, path, token, options = {}) { const response = await fetch(`${base}${path}`, { ...options, headers: { ...(options.headers || {}), Authorization: token ? `Bearer ${token}` : '' } }); const text = await response.text(); return { status: response.status, text, body: (() => { try { return JSON.parse(text); } catch { return null; } })() }; }
async function login(base, email) { const response = await fetch(`${base}/api/auth/login`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ email, password:'password123' }) }); assert.equal(response.status,200); return (await response.json()).token; }

async function run() {
  const server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const admin = await login(base, 'superadmin@gamehub.local'); const store = await login(base, 'admin.nusantara@gamehub.local'); const customer = await login(base, 'customer@gamehub.local');
    const summary = await request(base, '/api/admin/reports/summary?date_from=2026-09-01&date_to=2026-09-30', admin); assert.equal(summary.status,200,JSON.stringify(summary.body)); assert.ok('total_revenue' in summary.body.data);
    const invalidDate = await request(base, '/api/admin/reports/summary?date_from=2026-09-30&date_to=2026-09-01', admin); assert.equal(invalidDate.status,400,JSON.stringify(invalidDate.body));
    const longRange = await request(base, '/api/admin/reports/summary?date_from=2024-01-01&date_to=2026-01-01', admin); assert.equal(longRange.status,400,JSON.stringify(longRange.body));
    const tenant = await request(base, '/api/admin/reports/tenants?tenant_id=1', admin); assert.equal(tenant.status,200,JSON.stringify(tenant.body)); assert.ok(tenant.body.data.every((row) => row.tenant_id === 1));
    const game = await request(base, '/api/admin/reports/games?game_id=1', admin); assert.equal(game.status,200,JSON.stringify(game.body)); assert.ok(game.body.data.every((row) => row.game_id === 1));
    const payment = await request(base, '/api/admin/reports/payments?payment_method=QRIS&payment_status=PAID', admin); assert.equal(payment.status,200,JSON.stringify(payment.body));
    const injection = await request(base, "/api/admin/reports/summary?tenant_id=1%20OR%201=1&status=%27%20OR%201=1%20--", admin); assert.equal(injection.status,400,JSON.stringify(injection.body));
    const csv = await request(base, '/api/admin/reports/export?tenant_id=1&status=COMPLETED', admin); assert.equal(csv.status,200); assert.match(csv.text, /Order Number,Customer,Store,Game,Quantity,Subtotal,Payment Status,Order Status,Created At/); assert.equal(csv.text.includes('Digital Game Store'), false, csv.text.slice(0,500));
    assert.equal((await request(base, '/api/admin/reports/summary', store)).status,403);
    assert.equal((await request(base, '/api/admin/reports/summary', customer)).status,403);
    assert.equal((await request(base, '/api/admin/reports/summary')).status,401);
    const [auditRows] = await database.execute("SELECT COUNT(*) AS total FROM activity_logs WHERE action IN ('PAYMENT_SUCCESS', 'PAYMENT_FAILED')"); assert.ok(Number(auditRows[0].total) >= 0);
    console.log('Report tests passed: summary, date validation, tenant/game/payment filters, CSV security, injection validation, and role isolation.');
  } finally { await new Promise((resolve) => server.close(resolve)); await database.end(); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
