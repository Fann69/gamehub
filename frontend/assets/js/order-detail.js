const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

function parseOrderId() {
  const params = new URLSearchParams(window.location.search);
  return Number(params.get('id')) || null;
}

async function loadOrderDetail() {
  const orderId = parseOrderId();
  if (!orderId) {
    document.querySelector('#detail-panel').innerHTML = '<p>Pesanan tidak valid.</p>';
    return;
  }

  try {
    const result = await apiFetch(`/orders/${orderId}`);
    const order = result.data || {};
    const items = order.items || [];
    document.querySelector('#detail-panel').innerHTML = `
      <h2>Detail Pesanan</h2>
      <div class="row"><strong>Nomor Order</strong><span>${order.order_number}</span></div>
      <div class="row"><strong>Tanggal</strong><span>${order.created_at}</span></div>
      <div class="row"><strong>Status</strong><span class="badge ${String(order.status).toLowerCase()}">${order.status}</span></div>
      <div class="row"><strong>Pembayaran</strong><span class="badge ${String(order.payment_status).toLowerCase()}">${order.payment_status}</span></div>
      <hr>
      ${items.map((item) => `
        <div class="row"><span>${item.store_name} / ${item.game_name}</span><strong>${money(item.subtotal)}</strong></div>
      `).join('')}
      <hr>
      <div class="row"><strong>Total</strong><strong>${money(order.total_amount)}</strong></div>
    `;
  } catch (error) {
    document.querySelector('#detail-panel').innerHTML = `<p>${error.message}</p>`;
  }
}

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
    await loadOrderDetail();
  } catch (error) {
    logout();
  }
}

boot();
