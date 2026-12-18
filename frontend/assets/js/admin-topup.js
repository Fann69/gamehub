const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const money = (v) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(v || 0)).replace(/\s/g, ' ');

const messageEl = document.querySelector('#message');
const modalMessage = document.querySelector('#modal-message');
const pkgDialog = document.querySelector('#pkg-dialog');
const pkgForm = document.querySelector('#pkg-form');

let topupGames = [];
let packages = [];

function showMessage(el, text, isError = false) {
  el.textContent = text;
  el.className = `${el === messageEl ? 'message' : 'form-message'}${isError ? ' error' : ''}`;
}

async function loadGamesOptions() {
  const res = await apiFetch('/public/topup/games');
  topupGames = res.data || [];
  document.querySelector('#pkg-game').innerHTML = topupGames.map((g) => `<option value="${g.id}">${esc(g.name)} (${esc(g.currency_name)})</option>`).join('');
}

async function loadOrders() {
  const body = document.querySelector('#topup-orders-body');
  try {
    const res = await apiFetch('/store/topup/orders');
    const rows = res.data || [];
    document.querySelector('#orders-count').textContent = `${rows.length} order`;
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="8" class="empty">Belum ada pesanan top up untuk toko Anda.</td></tr>';
      return;
    }

    body.innerHTML = rows.map((order) => {
      const target = order.server_id ? `${order.game_user_id} (${order.server_id})` : order.game_user_id;
      const canDecide = order.payment_status === 'UNPAID' && (order.status === 'PENDING' || order.status === 'PROCESSING');
      return `
        <tr>
          <td><strong>${esc(order.order_number)}</strong><small>${esc(order.created_at)}</small></td>
          <td><strong>${esc(order.customer_name || '-')}</strong><small>${esc(order.customer_email || '')}</small></td>
          <td><strong>${esc(order.game_name)}</strong><small>${esc(order.package_name)}</small></td>
          <td><code>${esc(target)}</code>${order.nickname_note ? `<small>${esc(order.nickname_note)}</small>` : ''}</td>
          <td>
            <strong>${esc(order.payment_method)} · ${esc(order.payment_channel)}</strong>
            <small><span class="sub-pill ${order.customer_confirmed_at ? 'yes' : 'no'}">${order.customer_confirmed_at ? 'Sudah konfirmasi bayar' : 'Belum konfirmasi'}</span></small>
          </td>
          <td>${money(order.amount)}</td>
          <td><span class="badge ${order.status === 'COMPLETED' ? 'badge-active' : 'badge-draft'}">${esc(order.status)} / ${esc(order.payment_status)}</span></td>
          <td>
            <div class="row-actions">
              ${canDecide ? `<button class="table-action" data-order-action="approve" data-order-id="${order.id}">Selesaikan</button><button class="table-action danger" data-order-action="reject" data-order-id="${order.id}">Tolak</button>` : (order.delivery_ref ? `<code>${esc(order.delivery_ref)}</code>` : '-')}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    body.innerHTML = `<tr><td colspan="8" class="empty">${esc(error.message)}</td></tr>`;
  }
}

async function loadPackages() {
  const body = document.querySelector('#topup-packages-body');
  try {
    const res = await apiFetch('/store/topup/packages');
    packages = res.data || [];
    document.querySelector('#packages-count').textContent = `${packages.length} paket`;
    if (packages[0]?.store_name) {
      document.querySelector('#store-name').textContent = packages[0].store_name;
    }
    if (!packages.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">Belum ada paket top up di toko ini.</td></tr>';
      return;
    }

    body.innerHTML = packages.map((pkg) => `
      <tr>
        <td><strong>${esc(pkg.game_name)}</strong><small>${esc(pkg.currency_name)}</small></td>
        <td>${esc(pkg.package_name)}</td>
        <td>${Number(pkg.nominal_amount || 0).toLocaleString('id-ID')}</td>
        <td><strong>${money(pkg.final_price)}</strong><small>${money(pkg.price)} (${pkg.discount}% diskon)</small></td>
        <td>${esc(pkg.process_time)}</td>
        <td><span class="badge badge-${String(pkg.status).toLowerCase()}">${esc(pkg.status)}</span></td>
        <td>
          <div class="row-actions">
            <button class="table-action" data-pkg-action="edit" data-pkg-id="${pkg.id}">Edit</button>
            <button class="table-action danger" data-pkg-action="delete" data-pkg-id="${pkg.id}">Hapus</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (error) {
    body.innerHTML = `<tr><td colspan="7" class="empty">${esc(error.message)}</td></tr>`;
  }
}

function openPackageModal(pkg = null) {
  pkgForm.reset();
  document.querySelector('#pkg-id').value = pkg?.id || '';
  document.querySelector('#pkg-modal-eyebrow').textContent = pkg ? 'EDIT PACKAGE' : 'NEW PACKAGE';
  document.querySelector('#pkg-modal-title').textContent = pkg ? 'Edit Paket Top Up' : 'Tambah Paket Top Up';
  document.querySelector('#pkg-game').value = pkg?.topup_game_id || topupGames[0]?.id || '';
  document.querySelector('#pkg-name').value = pkg?.package_name || '';
  document.querySelector('#pkg-nominal').value = pkg?.nominal_amount || '';
  document.querySelector('#pkg-price').value = pkg?.price ?? '';
  document.querySelector('#pkg-discount').value = pkg?.discount ?? 0;
  document.querySelector('#pkg-status').value = pkg?.status || 'ACTIVE';
  document.querySelector('#pkg-process').value = pkg?.process_time || 'Instan (1-5 Menit)';
  modalMessage.textContent = '';
  pkgDialog.showModal();
}

pkgForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.querySelector('#pkg-id').value;
  const payload = {
    topup_game_id: Number(document.querySelector('#pkg-game').value),
    package_name: document.querySelector('#pkg-name').value,
    nominal_amount: Number(document.querySelector('#pkg-nominal').value),
    price: Number(document.querySelector('#pkg-price').value),
    discount: Number(document.querySelector('#pkg-discount').value || 0),
    status: document.querySelector('#pkg-status').value,
    process_time: document.querySelector('#pkg-process').value
  };
  try {
    await apiFetch(id ? `/store/topup/packages/${id}` : '/store/topup/packages', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload)
    });
    pkgDialog.close();
    showMessage(messageEl, 'Paket top up berhasil disimpan.');
    await loadPackages();
  } catch (error) {
    showMessage(modalMessage, error.message, true);
  }
});

document.querySelector('#topup-orders-body').addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-order-action]');
  if (!btn) return;
  const action = btn.dataset.orderAction;
  const id = btn.dataset.orderId;
  let deliveryRef = '';
  if (action === 'approve') {
    const input = window.prompt('Masukkan Referensi Pengiriman Top Up (opsional, biarkan kosong untuk otomatis):', '');
    if (input === null) return;
    deliveryRef = input;
  } else if (!window.confirm('Yakin ingin menolak order top up ini?')) {
    return;
  }

  try {
    const res = await apiFetch(`/store/topup/orders/${id}/${action}`, {
      method: 'POST',
      body: JSON.stringify(action === 'approve' ? { delivery_ref: deliveryRef } : {})
    });
    showMessage(messageEl, res.message || 'Status order top up diperbarui.');
    await loadOrders();
  } catch (error) {
    showMessage(messageEl, error.message, true);
  }
});

document.querySelector('#topup-packages-body').addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-pkg-action]');
  if (!btn) return;
  const pkg = packages.find((p) => p.id === Number(btn.dataset.pkgId));
  if (!pkg) return;

  if (btn.dataset.pkgAction === 'edit') {
    openPackageModal(pkg);
    return;
  }

  if (!window.confirm(`Hapus/nonaktifkan paket ${pkg.package_name}?`)) return;
  try {
    const res = await apiFetch(`/store/topup/packages/${pkg.id}`, { method: 'DELETE' });
    showMessage(messageEl, res.message || 'Paket diperbarui.');
    await loadPackages();
  } catch (error) {
    showMessage(messageEl, error.message, true);
  }
});

document.querySelector('#open-pkg-create').addEventListener('click', () => openPackageModal());
document.querySelector('#menu-toggle').addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open'));

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'STORE_ADMIN') return redirectByRole(me.user.role);
    document.querySelector('#user-name').textContent = me.user.name;
    document.querySelector('#avatar').textContent = me.user.name[0].toUpperCase();
    await loadGamesOptions();
    await Promise.all([loadOrders(), loadPackages()]);
  } catch (error) {
    logout();
  }
}

boot();
