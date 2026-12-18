const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');
const statusFilter = (new URLSearchParams(window.location.search).get('filter') || '').toLowerCase();

async function loadOrders() {
  try {
    const result = await apiFetch('/orders/my-orders');
    let rows = result.data || [];
    if (statusFilter === 'unpaid') {
      rows = rows.filter((o) => String(o.payment_status).toUpperCase() === 'UNPAID' && String(o.status).toUpperCase() !== 'CANCELLED');
    } else if (statusFilter === 'processing') {
      rows = rows.filter((o) => String(o.status).toUpperCase() === 'PROCESSING');
    } else if (statusFilter === 'completed') {
      rows = rows.filter((o) => String(o.status).toUpperCase() === 'COMPLETED');
    }
    const tbody = document.querySelector('#orders-body');

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7">Belum ada pesanan pada kategori ini.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((order) => {
      const needsPayment = String(order.payment_status || '').toUpperCase() === 'UNPAID';
      const paymentLink = needsPayment ? `<a class="button secondary" href="payment.html?id=${order.id}">Bayar</a>` : '<span class="badge paid">Lunas</span>';

      return `
        <tr>
          <td>${order.order_number}</td>
          <td>${order.created_at}</td>
          <td>${money(order.total_amount)}</td>
          <td><span class="badge ${String(order.status).toLowerCase()}">${order.status}</span></td>
          <td><span class="badge ${String(order.payment_status).toLowerCase()}">${order.payment_status}</span></td>
          <td><a class="button secondary" href="order-detail.html?id=${order.id}">Lihat Detail</a></td>
          <td>${paymentLink}</td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    document.querySelector('#orders-body').innerHTML = `<tr><td colspan="7">${error.message}</td></tr>`;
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
    await loadOrders();
  } catch (error) {
    logout();
  }
}

boot();
