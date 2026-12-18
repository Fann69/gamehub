const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

function badgeClass(value) {
  return String(value || 'unknown').toLowerCase();
}

async function loadStoreOrders() {
  try {
    const result = await apiFetch('/store/orders');
    const body = document.querySelector('#store-orders-body');
    const rows = result.data || [];

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7">Belum ada pesanan untuk toko Anda.</td></tr>';
      return;
    }

    body.innerHTML = rows.map((order) => `
      <tr>
        <td><a href="order-detail.html?id=${order.id}" style="color:#7ee7d4; text-decoration:none;">${order.order_number}</a></td>
        <td>${order.customer_name || '-'}</td>
        <td>${money(order.total_amount)}</td>
        <td><span class="badge ${badgeClass(order.status)}">${order.status}</span></td>
        <td><span class="badge ${badgeClass(order.payment_status)}">${order.payment_status}</span></td>
        <td>${order.created_at}</td>
        <td><a href="order-detail.html?id=${order.id}" class="button secondary" style="display:inline-block; padding:8px 12px; border-radius:8px; text-decoration:none; background:transparent; border:1px solid #40506a; color:#edf2ff;">Detail</a>${order.payment_id && order.can_decide_payment && order.payment_status_detail === 'PENDING' ? `<button class="button confirm-payment" data-payment-id="${order.payment_id}" data-payment-action="success">Konfirmasi</button><button class="button reject-payment" data-payment-id="${order.payment_id}" data-payment-action="failed">Tolak</button>` : ''}</td>
      </tr>
    `).join('');
  } catch (error) {
    document.querySelector('#store-orders-body').innerHTML = `<tr><td colspan="7">${error.message}</td></tr>`;
  }
}

async function decidePayment(paymentId, decision) {
  const label = decision === 'success' ? 'mengonfirmasi' : 'menolak';
  if (!window.confirm(`Yakin ingin ${label} pembayaran ini?`)) return;
  try {
    await apiFetch(`/store/payments/${paymentId}/simulate-${decision}`, { method: 'POST' });
    await loadStoreOrders();
  } catch (error) {
    document.querySelector('#store-orders-body').insertAdjacentHTML('afterbegin', `<tr><td colspan="7" style="color:#fca5a5">${error.message}</td></tr>`);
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
    await loadStoreOrders();
    document.querySelector('#store-orders-body').addEventListener('click', (event) => {
      const button = event.target.closest('[data-payment-action]');
      if (button) decidePayment(button.dataset.paymentId, button.dataset.paymentAction);
    });
  } catch (error) {
    logout();
  }
}

boot();
