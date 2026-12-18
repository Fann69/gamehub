const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

async function loadAdminOrders() {
  try {
    const result = await apiFetch('/admin/orders');
    const body = document.querySelector('#admin-orders-body');
    const rows = result.data || [];

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="6">Belum ada order.</td></tr>';
      return;
    }

    body.innerHTML = rows.map((order) => `
      <tr>
        <td>${order.order_number}</td>
        <td>${order.customer_name || '-'}</td>
        <td>${money(order.total_amount)}</td>
        <td><span class="badge ${String(order.status).toLowerCase()}">${order.status}</span></td>
        <td><span class="badge ${String(order.payment_status).toLowerCase()}">${order.payment_status}</span></td>
        <td>${order.created_at}</td>
      </tr>
    `).join('');
  } catch (error) {
    document.querySelector('#admin-orders-body').innerHTML = `<tr><td colspan="6">${error.message}</td></tr>`;
  }
}

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }

  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'SUPERADMIN') {
      return redirectByRole(me.user.role);
    }
    await loadAdminOrders();
  } catch (error) {
    logout();
  }
}

boot();
