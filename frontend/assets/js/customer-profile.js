function showMessage(text, isError = false) {
  const element = document.querySelector('#profile-message');
  element.textContent = text;
  element.className = `message ${isError ? 'error' : 'success'}`;
}

const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));

function renderProfileEwallets(wallets = []) {
  const grid = document.querySelector('#profile-ewallets-grid');
  if (!grid) return;

  const providers = [
    { code: 'DANA', label: 'DANA', cls: 'dana', desc: 'Dompet digital DANA Indonesia' },
    { code: 'OVO', label: 'OVO', cls: 'ovo', desc: 'Dompet digital OVO Cash / Points' },
    { code: 'GOPAY', label: 'GoPay', cls: 'gopay', desc: 'Pembayaran GoPay / Gojek' },
    { code: 'SHOPEEPAY', label: 'ShopeePay', cls: 'shopeepay', desc: 'Pembayaran cepat ShopeePay' }
  ];

  grid.innerHTML = providers.map((p) => {
    const linked = wallets.find((w) => String(w.provider).toUpperCase() === p.code);
    return `
      <article class="ewallet-card ${linked ? 'connected' : ''}">
        <div class="ewallet-card-top">
          <span class="wallet-brand-pill ${p.cls}">${p.label}</span>
          <span class="ewallet-status-tag">${linked ? '✓ Terhubung' : 'Belum terhubung'}</span>
        </div>
        <div>
          <strong style="display:block;font-size:15px">${linked ? esc(linked.account_number_masked) : p.label}</strong>
          <small style="color:#64748b">${linked ? (linked.account_name ? `a.n. ${esc(linked.account_name)}` : `Terhubung sejak ${esc(linked.connected_at)}`) : p.desc}</small>
        </div>
        <div class="ewallet-card-actions">
          <button type="button" class="button ${linked ? 'secondary' : ''}" data-open-wallet="${p.code}">${linked ? 'Ubah Nomor' : `Hubungkan ${p.label}`}</button>
          ${linked ? `<button type="button" class="button secondary" style="color:#be123c;border-color:#fecdd3" data-unlink-wallet="${p.code}">Putuskan</button>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

window.addEventListener('ewallets:updated', (event) => {
  renderProfileEwallets(event.detail || []);
});

document.querySelector('#profile-ewallets-grid')?.addEventListener('click', async (event) => {
  const unlinkBtn = event.target.closest('[data-unlink-wallet]');
  if (!unlinkBtn) return;
  const prov = unlinkBtn.dataset.unlinkWallet;
  if (!window.confirm(`Putuskan koneksi akun ${prov}?`)) return;
  try {
    const res = await apiFetch(`/customer/ewallets/${encodeURIComponent(prov)}`, { method: 'DELETE' });
    showMessage(res.message || `Koneksi ${prov} diputuskan.`);
    if (typeof window.refreshCustomerEwallets === 'function') {
      renderProfileEwallets(await window.refreshCustomerEwallets());
    }
  } catch (error) {
    showMessage(error.message || 'Gagal memutuskan e-wallet.', true);
  }
});

async function loadProfile() {
  try {
    const result = await apiFetch('/customer/profile');
    const profile = result.data || {};
    document.querySelector('[name="name"]').value = profile.name || '';
    document.querySelector('[name="email"]').value = profile.email || '';
    document.querySelector('[name="phone"]').value = profile.phone || '';
    document.querySelector('[name="role"]').value = profile.role || 'CUSTOMER';
  } catch (error) {
    showMessage(error.message || 'Gagal memuat profil.', true);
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

    const cartBadge = document.querySelector('#cart-count');
    try {
      const countResult = await apiFetch('/cart/count');
      cartBadge.textContent = countResult.data?.total_items ?? 0;
    } catch (error) {
      cartBadge.textContent = '0';
    }

    await loadProfile();
    if (typeof window.refreshCustomerEwallets === 'function') {
      renderProfileEwallets(await window.refreshCustomerEwallets());
    }
    const connectParam = new URLSearchParams(window.location.search).get('connect');
    if (connectParam && typeof window.openEwalletModal === 'function') {
      window.openEwalletModal(connectParam);
    }
  } catch (error) {
    console.error(error);
    logout();
  }
}

document.querySelector('#profile-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const form = event.currentTarget;
  const payload = {
    name: form.name.value,
    phone: form.phone.value
  };

  try {
    const result = await apiFetch('/customer/profile', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    showMessage(result.message || 'Profil berhasil disimpan');
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    currentUser.name = result.data?.name || currentUser.name;
    localStorage.setItem('user', JSON.stringify(currentUser));
    const customerNameEl = document.querySelector('#customer-name');
    if (customerNameEl) {
      customerNameEl.textContent = result.data?.name || currentUser.name;
    }
  } catch (error) {
    showMessage(error.message || 'Gagal memperbarui profil.', true);
  }
});

boot();
