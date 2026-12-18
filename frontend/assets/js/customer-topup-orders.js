const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');
const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));

function showMessage(text, isError = false) {
  const el = document.querySelector('#topup-orders-message');
  if (!el) return;
  el.textContent = text;
  el.className = `message show${isError ? ' error' : ''}`;
}

async function loadTopupOrders() {
  const tbody = document.querySelector('#topup-orders-body');
  try {
    const res = await apiFetch('/topup/orders/my');
    const rows = res.data || [];
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="8">Belum ada transaksi top up. <a href="../public/topup.html">Mulai Top Up sekarang &rarr;</a></td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((order) => {
      const target = order.server_id ? `${order.game_user_id} (${order.server_id})` : order.game_user_id;
      let actionHtml = '-';
      if (order.payment_status === 'UNPAID' && (order.status === 'PENDING' || order.status === 'PROCESSING')) {
        actionHtml = order.customer_confirmed_at
          ? '<span class="badge pending">Menunggu verifikasi toko</span>'
          : `<button class="button" type="button" data-confirm-id="${order.id}">Saya Sudah Bayar</button>`;
      } else if (order.delivery_ref) {
        actionHtml = `<code>${esc(order.delivery_ref)}</code>`;
      }

      return `
        <tr>
          <td><strong>${esc(order.order_number)}</strong><br><small style="color:#77747d">${esc(order.created_at)}</small></td>
          <td><strong>${esc(order.game_name)}</strong><br><small>${esc(order.package_name)}</small></td>
          <td><code>${esc(target)}</code>${order.nickname_note ? `<br><small>${esc(order.nickname_note)}</small>` : ''}</td>
          <td>${esc(order.store_name)}</td>
          <td>${esc(order.payment_method)}<br><small>${esc(order.payment_channel)}</small></td>
          <td><strong>${money(order.amount)}</strong></td>
          <td>
            <span class="badge ${String(order.status).toLowerCase()}">${esc(order.status)}</span>
            <span class="badge ${String(order.payment_status).toLowerCase()}">${esc(order.payment_status)}</span>
          </td>
          <td>${actionHtml}</td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="8">${esc(error.message || 'Gagal memuat riwayat top up.')}</td></tr>`;
  }
}

document.querySelector('#topup-orders-body').addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-confirm-id]');
  if (!btn) return;
  btn.disabled = true;
  try {
    const res = await apiFetch(`/topup/orders/${btn.dataset.confirmId}/confirm-submitted`, { method: 'POST' });
    showMessage(res.message || 'Konfirmasi pembayaran diterima.');
    await loadTopupOrders();
  } catch (error) {
    btn.disabled = false;
    showMessage(error.message || 'Gagal mengirim konfirmasi.', true);
  }
});

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'CUSTOMER') return redirectByRole(me.user.role);
    await loadTopupOrders();
  } catch (error) {
    logout();
  }
}

boot();
