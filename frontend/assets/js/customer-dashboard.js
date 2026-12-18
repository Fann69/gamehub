const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

function renderSummary(summary) {
  document.querySelector('#customer-name').textContent = summary.customer_name || 'Player';
  document.querySelector('#total-orders').textContent = summary.total_orders ?? 0;
  document.querySelector('#completed-orders').textContent = summary.completed_orders ?? 0;
  document.querySelector('#total-spent').textContent = money(summary.total_spent ?? 0);
  document.querySelector('#owned-games').textContent = summary.owned_games ?? 0;
  document.querySelector('#owned-keys').textContent = summary.owned_game_keys ?? 0;
  document.querySelector('#wishlist-total').textContent = summary.wishlist_count ?? 0;

  const walletSpent = document.querySelector('#wallet-spent');
  if (walletSpent) walletSpent.textContent = money(summary.total_spent ?? 0);
  const completedStep = document.querySelector('#step-completed-count');
  if (completedStep) completedStep.textContent = summary.completed_orders ?? 0;
  const unpaidStep = document.querySelector('#step-unpaid-count');
  if (unpaidStep) unpaidStep.textContent = summary.pending_orders ?? 0;
}

function renderRecentWishlist(rows) {
  const container = document.querySelector('#recent-wishlist');
  if (!rows.length) { container.innerHTML = '<p class="empty">Belum ada game yang disimpan.</p>'; return; }
  container.innerHTML = rows.slice(0, 4).map((game) => `<div style="padding:10px 0;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;gap:12px;"><div><strong>${game.game_name}</strong><br><small style="color:#64748b">${game.store_name}</small></div><a class="small-link" href="../public/game-detail.html?id=${game.game_id}">Lihat</a></div>`).join('');
}

function renderRecentOrders(rows) {
  const container = document.querySelector('#recent-orders');
  if (!rows.length) {
    container.innerHTML = '<p class="empty">Belum ada pesanan.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr><th>Order</th><th>Total</th><th>Status</th><th>Pembayaran</th></tr>
      </thead>
      <tbody>
        ${rows.map((order) => `
          <tr>
            <td>${order.order_number}</td>
            <td>${money(order.total_amount)}</td>
            <td><span class="badge ${String(order.status).toLowerCase()}">${order.status}</span></td>
            <td><span class="badge ${String(order.payment_status).toLowerCase()}">${order.payment_status}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderRecentLibrary(rows) {
  const container = document.querySelector('#recent-library');
  if (!rows.length) {
    container.innerHTML = '<p class="empty">Belum ada game yang dimiliki.</p>';
    return;
  }

  container.innerHTML = rows.map((game) => `
    <div style="padding:10px 0; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; gap:12px; align-items:center;">
      <div>
        <div style="font-weight:700;">${game.game_name}</div>
        <small style="color:#64748b;">${game.store_name}</small>
      </div>
      <a class="small-link" href="game-keys.html">Lihat Key</a>
    </div>
  `).join('');
}

async function loadCartBadge() {
  const badge = document.querySelector('#cart-count');
  const headerBadge = document.querySelector('#header-cart-badge');

  try {
    const result = await apiFetch('/cart/count');
    const total = result.data?.total_items ?? 0;
    if (badge) badge.textContent = total;
    if (headerBadge) headerBadge.textContent = total;
  } catch (error) {
    if (badge) badge.textContent = '0';
    if (headerBadge) headerBadge.textContent = '0';
  }
}

function renderDashboardEwallets(wallets = []) {
  ['DANA', 'OVO'].forEach((prov) => {
    const key = prov.toLowerCase();
    const box = document.querySelector(`#dash-wallet-${key}`);
    const statusEl = document.querySelector(`#dash-${key}-status`);
    const btnEl = document.querySelector(`#dash-${key}-btn`);
    if (!box || !statusEl || !btnEl) return;

    const found = wallets.find((w) => String(w.provider).toUpperCase() === prov);
    if (found) {
      box.classList.add('connected');
      statusEl.textContent = found.account_number_masked;
      btnEl.textContent = 'Kelola';
      btnEl.classList.add('connected');
    } else {
      box.classList.remove('connected');
      statusEl.textContent = 'Belum terhubung';
      btnEl.textContent = 'Hubungkan';
      btnEl.classList.remove('connected');
    }
  });
}

window.addEventListener('ewallets:updated', (event) => {
  renderDashboardEwallets(event.detail || []);
});

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }

  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'CUSTOMER') {
      return redirectByRole(me.user.role);
    }

    const summaryResult = await apiFetch('/customer/dashboard/summary');
    const recentOrders = await apiFetch('/customer/orders/recent');
    const libraryResult = await apiFetch('/customer/library');
    const wishlistResult = await apiFetch('/wishlist?limit=4');
    const wishlistCount = await apiFetch('/wishlist/count');
    const [allOrdersRes, topupOrdersRes] = await Promise.all([
      apiFetch('/orders/my-orders').catch(() => ({ data: [] })),
      apiFetch('/topup/orders/my').catch(() => ({ data: [] }))
    ]);

    renderSummary({
      customer_name: me.user?.name || 'Player',
      ...summaryResult.data
      ,wishlist_count: wishlistCount.data.count
    });
    const allOrders = allOrdersRes.data || [];
    const unpaidCnt = allOrders.filter((o) => String(o.payment_status).toUpperCase() === 'UNPAID' && String(o.status).toUpperCase() !== 'CANCELLED').length;
    const procCnt = allOrders.filter((o) => String(o.status).toUpperCase() === 'PROCESSING').length;
    const unpaidEl = document.querySelector('#step-unpaid-count');
    const procEl = document.querySelector('#step-processing-count');
    const topupEl = document.querySelector('#step-topup-count');
    if (unpaidEl) unpaidEl.textContent = unpaidCnt;
    if (procEl) procEl.textContent = procCnt;
    if (topupEl) topupEl.textContent = (topupOrdersRes.data || []).length;

    renderRecentOrders(recentOrders.data || []);
    renderRecentLibrary(libraryResult.data || []);
    renderRecentWishlist(wishlistResult.data || []);
    document.querySelector('#wishlist-count').textContent = wishlistCount.data.count;
    await loadCartBadge();
    if (typeof window.refreshCustomerEwallets === 'function') {
      renderDashboardEwallets(await window.refreshCustomerEwallets());
    }
  } catch (error) {
    console.error(error);
    alert(error.message || 'Gagal memuat dashboard customer');
    logout();
  }
}

boot();
