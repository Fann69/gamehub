const periodSelect = document.querySelector('#period');
const dashboardMessage = document.querySelector('#dashboard-message');
const moneyFormatter = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
let currentSales = [];

function formatCurrency(value) {
  const amount = Number(value || 0);
  return moneyFormatter.format(Number.isFinite(amount) ? amount : 0).replace(/\s/g, ' ');
}

function formatNumber(value) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(amount) ? amount : 0);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function showMessage(message, isError = false) {
  dashboardMessage.textContent = message;
  dashboardMessage.className = `dashboard-message${isError ? ' error' : ''}`;
}

function statusBadge(status) {
  const value = String(status || '-');
  return `<span class="badge badge-${value.toLowerCase()}">${escapeHtml(value)}</span>`;
}

function renderSummary(summary) {
  const values = {
    'total-games': formatNumber(summary.total_games),
    'total-keys': formatNumber(summary.total_keys),
    'available-keys': formatNumber(summary.available_keys),
    'sold-keys': formatNumber(summary.sold_keys),
    'total-orders': formatNumber(summary.total_orders),
    'total-revenue': formatCurrency(summary.total_revenue),
    'paid-orders': formatNumber(summary.paid_orders),
    'pending-orders': formatNumber(summary.pending_orders)
  };

  Object.entries(values).forEach(([id, value]) => {
    const element = document.querySelector(`#${id}`);
    if (element) element.textContent = value;
  });
}

function renderTopGames(games) {
  const element = document.querySelector('#top-games');
  if (!games.length) {
    element.innerHTML = '<div class="empty-state">Belum ada penjualan pada periode ini.</div>';
    return;
  }

  element.innerHTML = games.map((game, index) => `
    <div class="rank-item">
      <span class="rank-number">${index + 1}</span>
      <div>
        <strong>${escapeHtml(game.game_name)}</strong>
        <small>${formatNumber(game.units_sold)} terjual</small>
      </div>
      <b>${formatCurrency(game.total_sales)}</b>
    </div>
  `).join('');
}

function renderRecentOrders(orders) {
  const element = document.querySelector('#recent-orders');
  if (!orders.length) {
    element.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada pesanan.</td></tr>';
    return;
  }

  element.innerHTML = orders.map((order) => `
    <tr>
      <td><code>${escapeHtml(order.order_number)}</code></td>
      <td>${escapeHtml(order.customer_name || '-')}</td>
      <td>${formatCurrency(order.total_amount)}</td>
      <td>${statusBadge(order.payment_status)}</td>
      <td>${statusBadge(order.status)}</td>
      <td>${escapeHtml(order.created_at || '-')}</td>
    </tr>
  `).join('');
}

function renderInventory(items) {
  const element = document.querySelector('#inventory-body');
  if (!items.length) {
    element.innerHTML = '<tr><td colspan="7" class="empty-state">Belum ada game di toko Anda.</td></tr>';
    return;
  }

  element.innerHTML = items.map((item) => `
    <tr>
      <td>${escapeHtml(item.game_name)}</td>
      <td>${statusBadge(item.status)}</td>
      <td>${formatNumber(item.stock)}</td>
      <td>${formatNumber(item.available_keys)}</td>
      <td>${formatNumber(item.reserved_keys)}</td>
      <td>${formatNumber(item.sold_keys)}</td>
      <td>${formatNumber(item.units_sold)}</td>
    </tr>
  `).join('');
}

function drawSalesChart(sales) {
  const canvas = document.querySelector('#sales-chart');
  const empty = document.querySelector('#chart-empty');
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  if (!sales.length || width < 10 || height < 10) {
    canvas.classList.add('hidden');
    empty.classList.remove('hidden');
    return;
  }

  canvas.classList.remove('hidden');
  empty.classList.add('hidden');

  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const padding = { top: 20, right: 20, bottom: 32, left: 52 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxRevenue = Math.max(...sales.map((item) => Number(item.revenue) || 0), 1);
  const maxOrders = Math.max(...sales.map((item) => Number(item.orders) || 0), 1);

  const x = (index) => padding.left + (sales.length === 1 ? chartWidth / 2 : (index / (sales.length - 1)) * chartWidth);
  const revenueY = (value) => padding.top + chartHeight - ((Number(value) || 0) / maxRevenue) * chartHeight;
  const ordersY = (value) => padding.top + chartHeight - ((Number(value) || 0) / maxOrders) * chartHeight;

  context.strokeStyle = '#273040';
  context.lineWidth = 1;
  for (let index = 0; index < 4; index += 1) {
    const y = padding.top + (chartHeight / 3) * index;
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
  }

  context.beginPath();
  sales.forEach((item, index) => {
    const pointX = x(index);
    const pointY = revenueY(item.revenue);
    if (index === 0) context.moveTo(pointX, pointY);
    else context.lineTo(pointX, pointY);
  });
  context.strokeStyle = '#65e6d2';
  context.lineWidth = 2.5;
  context.stroke();

  context.beginPath();
  sales.forEach((item, index) => {
    const pointX = x(index);
    const pointY = ordersY(item.orders);
    if (index === 0) context.moveTo(pointX, pointY);
    else context.lineTo(pointX, pointY);
  });
  context.strokeStyle = '#a78bfa';
  context.lineWidth = 2.5;
  context.stroke();

  sales.forEach((item, index) => {
    const pointX = x(index);
    const revenuePointY = revenueY(item.revenue);
    const ordersPointY = ordersY(item.orders);

    context.beginPath();
    context.fillStyle = '#65e6d2';
    context.arc(pointX, revenuePointY, 3.5, 0, Math.PI * 2);
    context.fill();

    context.beginPath();
    context.fillStyle = '#a78bfa';
    context.arc(pointX, ordersPointY, 3.5, 0, Math.PI * 2);
    context.fill();

    if (index % Math.max(1, Math.ceil(sales.length / 6)) === 0 || index === sales.length - 1) {
      context.fillStyle = '#8993a5';
      context.font = '11px DM Sans, sans-serif';
      context.fillText(String(item.date).slice(5), pointX - 11, height - 10);
    }
  });
}

async function loadDashboard() {
  const period = encodeURIComponent(periodSelect.value);
  showMessage('Memuat data dashboard toko...');

  try {
    const [summary, sales, topGames, recentOrders, inventory] = await Promise.all([
      apiFetch(`/store/dashboard/summary?period=${period}`),
      apiFetch(`/store/dashboard/sales?period=${period}`),
      apiFetch(`/store/dashboard/top-games?period=${period}`),
      apiFetch(`/store/dashboard/recent-orders?period=${period}`),
      apiFetch('/store/dashboard/inventory')
    ]);

    renderSummary(summary.data || {});
    renderTopGames(topGames.data || []);
    renderRecentOrders(recentOrders.data || []);
    renderInventory(inventory.data || []);
    currentSales = sales.data || [];
    drawSalesChart(currentSales);
    showMessage('Data toko terakhir diperbarui.');
  } catch (error) {
    showMessage('Gagal memuat data dashboard toko.', true);
    document.querySelector('#recent-orders').innerHTML = '<tr><td colspan="6" class="empty-state">Data gagal dimuat.</td></tr>';
    document.querySelector('#inventory-body').innerHTML = '<tr><td colspan="7" class="empty-state">Data gagal dimuat.</td></tr>';
  }
}

async function checkStoreAccess() {
  const token = localStorage.getItem('token');
  if (!token) {
    window.location.href = '../auth/login.html';
    return false;
  }

  try {
    const me = await apiFetch('/auth/me');
    if (me.user?.role !== 'STORE_ADMIN') {
      redirectByRole(me.user?.role);
      return false;
    }

    const user = me.user || {};
    document.querySelector('#user-name').textContent = user.name || 'Store Admin';
    document.querySelector('#avatar').textContent = (user.name || 'A').charAt(0).toUpperCase();

    const store = await apiFetch('/tenants/my-store');
    const storeName = store.data?.store_name || 'Toko Saya';
    document.querySelector('#store-name').textContent = storeName;
    return true;
  } catch (error) {
    logout();
    return false;
  }
}

periodSelect.addEventListener('change', loadDashboard);
window.addEventListener('resize', () => drawSalesChart(currentSales));
document.querySelector('#menu-toggle')?.addEventListener('click', () => {
  document.querySelector('#sidebar').classList.toggle('open');
});

checkStoreAccess().then((allowed) => {
  if (allowed) loadDashboard();
});
