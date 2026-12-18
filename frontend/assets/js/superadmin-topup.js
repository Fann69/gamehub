const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const money = (v) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(v || 0)).replace(/\s/g, ' ');

async function loadAdminTopupOrders() {
  const body = document.querySelector('#admin-topup-body');
  try {
    const res = await apiFetch('/admin/topup/orders');
    const rows = res.data || [];
    document.querySelector('#orders-count').textContent = `${rows.length} order`;
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">Belum ada order top up.</td></tr>';
      return;
    }

    body.innerHTML = rows.map((order) => {
      const target = order.server_id ? `${order.game_user_id} (${order.server_id})` : order.game_user_id;
      return `
        <tr>
          <td><strong>${esc(order.order_number)}</strong><small>${esc(order.created_at)}</small></td>
          <td><strong>${esc(order.customer_name || '-')}</strong><small>${esc(order.customer_email || '')}</small></td>
          <td>${esc(order.store_name)}</td>
          <td><strong>${esc(order.game_name)}</strong><small>${esc(order.package_name)}</small></td>
          <td><code>${esc(target)}</code></td>
          <td>${money(order.amount)}<small>${esc(order.payment_method)} · ${esc(order.payment_channel)}</small></td>
          <td><span class="badge ${order.status === 'COMPLETED' ? 'badge-active' : 'badge-draft'}">${esc(order.status)} / ${esc(order.payment_status)}</span></td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    body.innerHTML = `<tr><td colspan="7" class="empty">${esc(error.message)}</td></tr>`;
  }
}

document.querySelector('#menu-toggle').addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open'));

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'SUPERADMIN') return redirectByRole(me.user.role);
    document.querySelector('#user-name').textContent = me.user.name;
    document.querySelector('#avatar').textContent = me.user.name[0].toUpperCase();
    await loadAdminTopupOrders();
  } catch (error) {
    logout();
  }
}

boot();
