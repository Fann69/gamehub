const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

function parseOrderId() {
  const params = new URLSearchParams(window.location.search);
  return Number(params.get('id')) || null;
}

async function loadOrderDetail() {
  const orderId = parseOrderId();
  const panel = document.querySelector('#detail-panel');

  if (!orderId) {
    panel.innerHTML = '<p>Pesanan tidak valid.</p>';
    return;
  }

  try {
    const result = await apiFetch(`/store/orders/${orderId}`);
    const order = result.data || {};
    const items = order.items || [];
    const paymentActions = order.payment_id && order.can_decide_payment && order.payment_status_detail === 'PENDING' ? `
      <div class="payment-actions">
        <strong>Verifikasi Pembayaran</strong>
        <button class="button approve" data-payment-action="success">Tandai Berhasil</button>
        <button class="button reject" data-payment-action="failed">Tolak Pembayaran</button>
      </div>` : '';

    panel.innerHTML = `
      <h2>Detail Order Toko</h2>
      <div class="row"><strong>Nomor Order</strong><span>${order.order_number || '-'}</span></div>
      <div class="row"><strong>Customer</strong><span>${order.customer_name || '-'} (${order.customer_email || '-'})</span></div>
      <div class="row"><strong>Tanggal</strong><span>${order.created_at || '-'}</span></div>
      <div class="row"><strong>Status Order</strong><span class="badge ${String(order.status || 'pending').toLowerCase()}">${order.status || '-'}</span></div>
      <div class="row"><strong>Status Pembayaran</strong><span class="badge ${String(order.payment_status || 'unpaid').toLowerCase()}">${order.payment_status || '-'}</span></div>
      ${order.customer_confirmed_at ? '<div class="row"><strong>Customer menyatakan sudah bayar</strong><span>Menunggu pemeriksaan admin</span></div>' : ''}
      ${paymentActions}
      <hr>
      ${items.length ? items.map((item) => `
        <div class="row"><span>${item.store_name || '-'} / ${item.game_name || '-'}</span><strong>${money(item.subtotal)}</strong></div>
      `).join('') : '<p class="empty">Tidak ada item untuk order ini.</p>'}
      <hr>
      <div class="row"><strong>Total</strong><strong>${money(order.total_amount)}</strong></div>
    `;
    panel.querySelectorAll('[data-payment-action]').forEach((button) => {
      button.addEventListener('click', () => decidePayment(order.payment_id, button.dataset.paymentAction));
    });
  } catch (error) {
    panel.innerHTML = `<p>${error.message}</p>`;
  }
}

async function decidePayment(paymentId, decision) {
  const action = decision === 'success' ? 'menyetujui' : 'menolak';
  if (!window.confirm(`Yakin ingin ${action} pembayaran ini?`)) return;
  try {
    await apiFetch(`/store/payments/${paymentId}/simulate-${decision}`, { method: 'POST' });
    await loadOrderDetail();
  } catch (error) {
    document.querySelector('#detail-panel').insertAdjacentHTML('afterbegin', `<p style="color:#fca5a5">${error.message}</p>`);
  }
}

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }

  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'STORE_ADMIN') {
      return redirectByRole(me.user.role);
    }
    await loadOrderDetail();
  } catch (error) {
    logout();
  }
}

boot();
