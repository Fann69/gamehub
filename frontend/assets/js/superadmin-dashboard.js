const periodSelect = document.querySelector('#period');
const dashboardMessage = document.querySelector('#dashboard-message');
const currencyFormatter = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const numberFormatter = new Intl.NumberFormat('id-ID');
let currentSales = [];

function formatCurrency(value) {
  const amount = Number(value);
  return currencyFormatter.format(Number.isFinite(amount) ? amount : 0).replace(/\s/g, ' ');
}

function formatNumber(value) {
  const amount = Number(value);
  return numberFormatter.format(Number.isFinite(amount) ? amount : 0);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

function showDashboardMessage(message, isError = false) {
  dashboardMessage.textContent = message;
  dashboardMessage.className = `dashboard-message${isError ? ' error' : ''}`;
}

function setLoading(isLoading) {
  document.body.classList.toggle('is-loading', isLoading);
  if (isLoading) showDashboardMessage('Memuat data...');
}

function renderSummary(summary) {
  const values = {
    'total-users': formatNumber(summary.total_users),
    'total-customers': formatNumber(summary.total_customers),
    'total-store-admins': formatNumber(summary.total_store_admins),
    'total-tenants': formatNumber(summary.total_tenants),
    'active-tenants': formatNumber(summary.active_tenants),
    'total-games': formatNumber(summary.total_games),
    'total-orders': formatNumber(summary.total_orders),
    'total-revenue': formatCurrency(summary.total_revenue),
    'total-payments': formatNumber(summary.total_payments),
    'successful-payments': formatNumber(summary.successful_payments),
    'pending-payments': formatNumber(summary.pending_payments),
    'failed-payments': formatNumber(summary.failed_payments)
  };
  Object.entries(values).forEach(([id, value]) => { document.querySelector(`#${id}`).textContent = value; });
}

function statusBadge(status) {
  return `<span class="badge badge-${String(status).toLowerCase()}">${escapeHtml(status)}</span>`;
}

function renderTenants(tenants) {
  const element = document.querySelector('#tenant-list');
  if (!tenants.length) {
    element.innerHTML = '<tr><td colspan="5" class="empty-state">Belum ada data toko.</td></tr>';
    return;
  }
  element.innerHTML = tenants.map(tenant => `<tr><td><strong>${escapeHtml(tenant.store_name)}</strong></td><td>${statusBadge(tenant.status)}</td><td>${formatNumber(tenant.total_games)}</td><td>${formatNumber(tenant.total_orders)}</td><td>${formatCurrency(tenant.total_sales)}</td></tr>`).join('');
}

function renderRecentOrders(orders) {
  const element = document.querySelector('#recent-orders');
  if (!orders.length) {
    element.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada pesanan.</td></tr>';
    return;
  }
  element.innerHTML = orders.map(order => `<tr><td><code>${escapeHtml(order.order_number)}</code></td><td>${escapeHtml(order.customer_name)}</td><td>${formatCurrency(order.total_amount)}</td><td>${statusBadge(order.payment_status)}</td><td>${statusBadge(order.status)}</td><td>${escapeHtml(order.created_at)}</td></tr>`).join('');
}

function renderTopGames(games) {
  const element = document.querySelector('#top-games');
  if (!games.length) {
    element.innerHTML = '<div class="empty-state">Belum ada penjualan.</div>';
    return;
  }
  element.innerHTML = games.map((game, index) => `<div class="rank-item"><span class="rank-number">${index + 1}</span><div><strong>${escapeHtml(game.game_name)}</strong><small>${escapeHtml(game.store_name)} · ${formatNumber(game.units_sold)} terjual</small></div><b>${formatCurrency(game.total_sales)}</b></div>`).join('');
}

function renderTopStores(stores) {
  const element = document.querySelector('#top-stores');
  if (!stores.length) {
    element.innerHTML = '<div class="empty-state">Belum ada penjualan.</div>';
    return;
  }
  element.innerHTML = stores.map((store, index) => `<div class="rank-item"><span class="rank-number">${index + 1}</span><div><strong>${escapeHtml(store.store_name)}</strong><small>${formatNumber(store.total_orders)} pesanan</small></div><b>${formatCurrency(store.total_sales)}</b></div>`).join('');
}

function drawSalesChart(sales) {
  const canvas = document.querySelector('#sales-chart');
  const empty = document.querySelector('#chart-empty');
  canvas.classList.remove('hidden');
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);

  if (!sales.length || width < 10 || height < 10) {
    canvas.classList.add('hidden');
    empty.classList.remove('hidden');
    return;
  }
  canvas.classList.remove('hidden');
  empty.classList.add('hidden');

  const padding = { top: 20, right: 20, bottom: 36, left: 58 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxRevenue = Math.max(...sales.map(item => Number(item.revenue) || 0), 1);
  const maxOrders = Math.max(...sales.map(item => Number(item.orders) || 0), 1);
  const x = index => padding.left + (sales.length === 1 ? chartWidth / 2 : (index / (sales.length - 1)) * chartWidth);
  const revenueY = value => padding.top + chartHeight - ((Number(value) || 0) / maxRevenue) * chartHeight;
  const ordersY = value => padding.top + chartHeight - ((Number(value) || 0) / maxOrders) * chartHeight;

  context.font = '11px DM Sans, sans-serif';
  context.fillStyle = '#727987';
  context.strokeStyle = '#273040';
  context.lineWidth = 1;
  for (let index = 0; index < 4; index += 1) {
    const y = padding.top + (chartHeight / 3) * index;
    context.beginPath(); context.moveTo(padding.left, y); context.lineTo(width - padding.right, y); context.stroke();
    context.fillText(formatCurrency(maxRevenue - (maxRevenue / 3) * index).replace('Rp', 'Rp '), 4, y + 4);
  }

  const drawLine = (color, valueGetter, yGetter) => {
    context.beginPath();
    sales.forEach((item, index) => { const pointX = x(index); const pointY = yGetter(valueGetter(item)); index === 0 ? context.moveTo(pointX, pointY) : context.lineTo(pointX, pointY); });
    context.strokeStyle = color; context.lineWidth = 2.5; context.stroke();
    sales.forEach((item, index) => { context.beginPath(); context.arc(x(index), yGetter(valueGetter(item)), 3.5, 0, Math.PI * 2); context.fillStyle = color; context.fill(); });
  };
  drawLine('#65e6d2', item => item.revenue, revenueY);
  drawLine('#a78bfa', item => item.orders, ordersY);
  sales.forEach((item, index) => { if (index % Math.max(1, Math.ceil(sales.length / 6)) === 0 || index === sales.length - 1) { context.fillStyle = '#727987'; context.fillText(String(item.date).slice(5), x(index) - 14, height - 12); } });
}

async function loadDashboard() {
  setLoading(true);
  const period = encodeURIComponent(periodSelect.value);
  try {
    const [summary, sales, tenants, recentOrders, topGames, topStores] = await Promise.all([
      apiFetch(`/superadmin/dashboard/summary?period=${period}`),
      apiFetch(`/superadmin/dashboard/sales?period=${period}`),
      apiFetch(`/superadmin/dashboard/tenants?period=${period}`),
      apiFetch(`/superadmin/dashboard/recent-orders?period=${period}`),
      apiFetch(`/superadmin/dashboard/top-games?period=${period}`),
      apiFetch(`/superadmin/dashboard/top-stores?period=${period}`)
    ]);
    renderSummary(summary.data || {});
    renderTenants(tenants.data || []);
    renderRecentOrders(recentOrders.data || []);
    renderTopGames(topGames.data || []);
    renderTopStores(topStores.data || []);
    currentSales = sales.data || [];
    drawSalesChart(currentSales);
    showDashboardMessage('Data terakhir diperbarui.');
  } catch (error) {
    showDashboardMessage('Gagal memuat data dashboard. Silakan coba lagi.', true);
    document.querySelector('#tenant-list').innerHTML = '<tr><td colspan="5" class="empty-state">Data gagal dimuat.</td></tr>';
    document.querySelector('#recent-orders').innerHTML = '<tr><td colspan="6" class="empty-state">Data gagal dimuat.</td></tr>';
  } finally {
    setLoading(false);
  }
}

async function checkSuperadminAccess() {
  const token = localStorage.getItem('token');
  if (!token) { window.location.href = '../auth/login.html'; return false; }
  try {
    const result = await apiFetch('/auth/me');
    if (result.user?.role !== 'SUPERADMIN') { redirectByRole(result.user?.role); return false; }
    const name = result.user.name || 'Superadmin';
    document.querySelector('#user-name').textContent = name;
    document.querySelector('#welcome-name').textContent = name;
    document.querySelector('#avatar').textContent = name.charAt(0).toUpperCase();
    localStorage.setItem('user', JSON.stringify(result.user));
    return true;
  } catch (error) {
    logout();
    return false;
  }
}

document.querySelector('#period').addEventListener('change', loadDashboard);
document.querySelector('#menu-toggle').addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open'));
document.querySelectorAll('[data-placeholder]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); showDashboardMessage(`${link.dataset.placeholder} belum tersedia pada tahap ini.`); }));
window.addEventListener('resize', () => drawSalesChart(currentSales));

checkSuperadminAccess().then(allowed => { if (allowed) loadDashboard(); });
