(() => {
  const path = window.location.pathname;
  const isNested = path.includes('/pages/');
  const rootPrefix = isNested ? '../../' : '';

  const p = (rel) => `${rootPrefix}${rel}`;
  const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
  const money = (v) => new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(Number(v || 0)).replace(/\s/g, ' ');

  let cachedWallets = [];

  function findWallet(provider) {
    return cachedWallets.find((w) => String(w.provider).toUpperCase() === String(provider).toUpperCase()) || null;
  }

  function ensureEwalletDialog() {
    let dialog = document.querySelector('#gh-ewallet-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'gh-ewallet-dialog';
    dialog.className = 'gh-ewallet-dialog';
    dialog.innerHTML = `
      <form class="gh-ewallet-modal" id="gh-ewallet-form" method="dialog">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <h3 id="gh-ewallet-title">Hubungkan E-Wallet</h3>
          <button type="button" class="gh-btn" id="gh-ewallet-close" style="padding:4px 10px">&times;</button>
        </div>
        <p class="sub" id="gh-ewallet-sub">Hubungkan nomor HP DANA atau OVO untuk pembayaran cepat di GameHub.</p>
        <label>Provider E-Wallet
          <select id="gh-ewallet-provider" required>
            <option value="DANA">DANA</option>
            <option value="OVO">OVO</option>
            <option value="GOPAY">GoPay</option>
            <option value="SHOPEEPAY">ShopeePay</option>
            <option value="LINKAJA">LinkAja</option>
          </select>
        </label>
        <label>Nomor HP Terdaftar *
          <input id="gh-ewallet-number" type="tel" autocomplete="tel" placeholder="081234567890" required maxlength="20">
        </label>
        <label>Nama Pemilik Akun (Opsional)
          <input id="gh-ewallet-name" type="text" placeholder="Contoh: Arfandy" maxlength="120">
        </label>
        <div class="gh-ewallet-msg" id="gh-ewallet-msg"></div>
        <div class="gh-ewallet-actions">
          <button type="button" class="gh-btn gh-btn-danger" id="gh-ewallet-unlink" hidden>Putuskan</button>
          <button type="button" class="gh-btn" id="gh-ewallet-cancel">Batal</button>
          <button type="submit" class="gh-btn gh-btn-primary" id="gh-ewallet-save">Hubungkan</button>
        </div>
      </form>
    `;
    document.body.appendChild(dialog);

    const close = () => dialog.close();
    dialog.querySelector('#gh-ewallet-close').addEventListener('click', close);
    dialog.querySelector('#gh-ewallet-cancel').addEventListener('click', close);

    const providerSelect = dialog.querySelector('#gh-ewallet-provider');
    const syncDialogFields = () => {
      const prov = providerSelect.value;
      const existing = findWallet(prov);
      dialog.querySelector('#gh-ewallet-title').textContent = existing ? `Kelola Akun ${prov}` : `Hubungkan ${prov}`;
      dialog.querySelector('#gh-ewallet-number').value = existing?.account_number || '';
      dialog.querySelector('#gh-ewallet-name').value = existing?.account_name || '';
      dialog.querySelector('#gh-ewallet-unlink').hidden = !existing;
      dialog.querySelector('#gh-ewallet-save').textContent = existing ? 'Simpan Perubahan' : `Hubungkan ${prov}`;
      const msg = dialog.querySelector('#gh-ewallet-msg');
      msg.textContent = '';
      msg.className = 'gh-ewallet-msg';
    };
    providerSelect.addEventListener('change', syncDialogFields);

    dialog.querySelector('#gh-ewallet-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const saveBtn = dialog.querySelector('#gh-ewallet-save');
      const msg = dialog.querySelector('#gh-ewallet-msg');
      saveBtn.disabled = true;
      try {
        const res = await apiFetch('/customer/ewallets/link', {
          method: 'POST',
          body: JSON.stringify({
            provider: providerSelect.value,
            account_number: dialog.querySelector('#gh-ewallet-number').value.trim(),
            account_name: dialog.querySelector('#gh-ewallet-name').value.trim()
          })
        });
        msg.textContent = res.message || 'E-Wallet berhasil dihubungkan.';
        msg.className = 'gh-ewallet-msg success';
        await refreshEwallets();
        setTimeout(() => { dialog.close(); }, 600);
      } catch (error) {
        msg.textContent = error.message || 'Gagal menghubungkan e-wallet.';
        msg.className = 'gh-ewallet-msg error';
      } finally {
        saveBtn.disabled = false;
      }
    });

    dialog.querySelector('#gh-ewallet-unlink').addEventListener('click', async () => {
      const prov = providerSelect.value;
      const msg = dialog.querySelector('#gh-ewallet-msg');
      try {
        const res = await apiFetch(`/customer/ewallets/${encodeURIComponent(prov)}`, { method: 'DELETE' });
        msg.textContent = res.message || `${prov} diputuskan.`;
        msg.className = 'gh-ewallet-msg success';
        await refreshEwallets();
        setTimeout(() => { dialog.close(); }, 500);
      } catch (error) {
        msg.textContent = error.message || 'Gagal memutuskan e-wallet.';
        msg.className = 'gh-ewallet-msg error';
      }
    });

    dialog._syncFields = syncDialogFields;
    return dialog;
  }

  function openEwalletModal(provider = 'DANA') {
    const dialog = ensureEwalletDialog();
    dialog.querySelector('#gh-ewallet-provider').value = String(provider || 'DANA').toUpperCase();
    dialog._syncFields();
    closeAllPopovers();
    dialog.showModal();
  }

  window.openEwalletModal = openEwalletModal;

  async function refreshEwallets() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (!token || user?.role !== 'CUSTOMER' || typeof apiFetch !== 'function') return [];

    try {
      const res = await apiFetch('/customer/ewallets');
      cachedWallets = res.data || [];
      updatePopoverWalletButtons();
      window.dispatchEvent(new CustomEvent('ewallets:updated', { detail: cachedWallets }));
      return cachedWallets;
    } catch (error) {
      return [];
    }
  }

  window.refreshCustomerEwallets = refreshEwallets;

  function updatePopoverWalletButtons() {
    ['DANA', 'OVO'].forEach((prov) => {
      const btn = document.querySelector(`#pop-wallet-${prov.toLowerCase()}`);
      if (!btn) return;
      const wallet = findWallet(prov);
      if (wallet) {
        btn.textContent = `✓ ${wallet.account_number_masked}`;
        btn.classList.add('connected');
      } else {
        btn.textContent = 'Hubungkan';
        btn.classList.remove('connected');
      }
    });
  }

  function getSellerPopoverMarkup(user) {
    const isSeller = user?.role === 'STORE_ADMIN';
    const isSuper = user?.role === 'SUPERADMIN';
    const ctaHref = isSeller
      ? p('pages/admin/dashboard.html')
      : isSuper
        ? p('pages/superadmin/dashboard.html')
        : p('pages/public/berjualan.html');
    const ctaText = isSeller
      ? 'Buka Dashboard Toko'
      : isSuper
        ? 'Buka Dashboard Superadmin'
        : 'Daftar Jadi Penjual';

    return `
      <div class="mkt-popover-wrap" id="seller-popover-wrap">
        <button class="seller-trigger-btn" id="seller-trigger-btn" type="button" aria-expanded="false">
          <span aria-hidden="true">🏪</span>
          <span class="seller-btn-text">${isSeller ? 'Toko Saya' : 'Mulai Jualan'}</span>
        </button>
        <div class="mkt-popover seller-popover" id="seller-popover" hidden>
          <div class="seller-pop-hero">
            <div class="seller-pop-art" aria-hidden="true">🛍️</div>
            <div>
              <span>Saatnya Jadi #JuraganDigital</span>
              <h4>Yuk mulai jualan dan jadi Juragan Digital!</h4>
            </div>
          </div>
          <div class="seller-pop-points">
            <div class="seller-point">
              <span class="seller-point-ico">🎮</span>
              <p>Marketplace khusus produk digital.</p>
            </div>
            <div class="seller-point">
              <span class="seller-point-ico">🛡️</span>
              <p>Transaksi produk digital dengan aman.</p>
            </div>
            <div class="seller-point">
              <span class="seller-point-ico">⚡</span>
              <p>Proses transaksi &amp; pengiriman instan.</p>
            </div>
          </div>
          <a class="seller-pop-cta" href="${ctaHref}">${ctaText}</a>
        </div>
      </div>
    `;
  }

  function getAccountPopoverMarkup(user) {
    const initial = (user?.name || 'P').trim().charAt(0).toUpperCase();
    const firstName = (user?.name || 'Akun').trim().split(/\s+/)[0];
    const dashHref = user?.role === 'SUPERADMIN'
      ? p('pages/superadmin/dashboard.html')
      : user?.role === 'STORE_ADMIN'
        ? p('pages/admin/dashboard.html')
        : p('pages/customer/dashboard.html');
    const isCustomer = user?.role === 'CUSTOMER';

    return `
      <div class="mkt-popover-wrap" id="account-popover-wrap">
        <button class="account-trigger-btn" id="account-trigger-btn" type="button" aria-expanded="false">
          <span class="account-mini-avatar">${esc(initial)}</span>
          <span>${esc(firstName)}</span>
          <span style="font-size:10px;opacity:.85">▾</span>
        </button>
        <div class="mkt-popover" id="account-popover" hidden>
          <div class="account-pop-head">
            <div class="account-pop-avatar">${esc(initial)}</div>
            <div class="account-pop-user">
              <div class="account-pop-name-row">
                <strong>${esc(user?.name || 'Pembeli GameHub')}</strong>
                ${isCustomer ? `<a class="account-pop-edit" href="${p('pages/customer/profile.html')}" title="Edit Profil">✏️</a>` : ''}
              </div>
              <div class="account-pop-chips">
                <span class="account-chip">🎮 <span id="pop-owned-games">0</span> Game</span>
                <span class="account-chip">🔑 <span id="pop-owned-keys">0</span> Key</span>
              </div>
            </div>
          </div>

          ${isCustomer ? `
            <div class="account-wallet-strip">
              <div class="wallet-mini-item">
                <small><span class="wallet-brand-pill dana" style="font-size:9.5px;padding:1px 7px">DANA</span></small>
                <button type="button" class="wallet-mini-btn" id="pop-wallet-dana" data-open-wallet="DANA">Hubungkan</button>
              </div>
              <div class="wallet-mini-item">
                <small><span class="wallet-brand-pill ovo" style="font-size:9.5px;padding:1px 7px">OVO</span></small>
                <button type="button" class="wallet-mini-btn" id="pop-wallet-ovo" data-open-wallet="OVO">Hubungkan</button>
              </div>
              <div class="wallet-mini-item">
                <small>Total Belanja</small>
                <strong id="pop-total-spent">Rp 0</strong>
              </div>
            </div>

            <div class="account-orders-box">
              <div class="account-orders-head">
                <strong>Riwayat Pembelian</strong>
                <a href="${p('pages/customer/orders.html')}">Lihat Semua &raquo;</a>
              </div>
              <div class="account-order-steps">
                <a class="order-step-link" href="${p('pages/customer/orders.html?filter=unpaid')}">
                  <span class="order-step-ico">💳</span>
                  <span>Menunggu Pembayaran</span>
                </a>
                <a class="order-step-link" href="${p('pages/customer/orders.html?filter=processing')}">
                  <span class="order-step-ico">⏳</span>
                  <span>Menunggu Dikirim</span>
                </a>
                <a class="order-step-link" href="${p('pages/customer/topup-orders.html')}">
                  <span class="order-step-ico">⚡</span>
                  <span>Riwayat Top Up</span>
                </a>
                <a class="order-step-link" href="${p('pages/customer/orders.html?filter=completed')}">
                  <span class="order-step-ico">✅</span>
                  <span>Selesai</span>
                </a>
              </div>
            </div>

            <div class="account-menu-list">
              <a class="account-menu-item" href="${p('pages/customer/dashboard.html')}"><span>▦</span> Dashboard Pembeli</a>
              <a class="account-menu-item" href="${p('pages/customer/wishlist.html')}"><span>♡</span> Produk Favorit</a>
              <a class="account-menu-item" href="${p('pages/customer/notifications.html')}"><span>✉</span> Kotak Pesan &amp; Notifikasi</a>
              <a class="account-menu-item" href="${p('pages/customer/game-library.html')}"><span>🎮</span> Game Saya</a>
              <a class="account-menu-item" href="${p('pages/customer/game-keys.html')}"><span>🔑</span> Game Key Saya</a>
              <a class="account-menu-item" href="${p('pages/customer/profile.html')}"><span>⚙</span> Pengaturan Akun &amp; E-Wallet</a>
              <button class="account-menu-item danger" id="pop-logout-btn" type="button"><span>↪</span> Keluar</button>
            </div>
          ` : `
            <div class="account-menu-list">
              <a class="account-menu-item" href="${dashHref}"><span>▦</span> Buka Dashboard</a>
              <button class="account-menu-item danger" id="pop-logout-btn" type="button"><span>↪</span> Keluar</button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  function closeAllPopovers() {
    document.querySelectorAll('.mkt-popover').forEach((el) => { el.hidden = true; });
    document.querySelectorAll('#seller-trigger-btn, #account-trigger-btn').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
  }

  function bindPopoverToggle(triggerId, popId) {
    const trigger = document.querySelector(triggerId);
    const pop = document.querySelector(popId);
    if (!trigger || !pop) return;
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      const willOpen = pop.hidden;
      closeAllPopovers();
      pop.hidden = !willOpen;
      trigger.setAttribute('aria-expanded', String(willOpen));
    });
  }

  function hydrateCustomerPopoverStats() {
    if (typeof apiFetch !== 'function') return;
    apiFetch('/customer/dashboard/summary')
      .then((res) => {
        const data = res.data || {};
        const gamesEl = document.querySelector('#pop-owned-games');
        const keysEl = document.querySelector('#pop-owned-keys');
        const spentEl = document.querySelector('#pop-total-spent');
        if (gamesEl) gamesEl.textContent = data.owned_games ?? 0;
        if (keysEl) keysEl.textContent = data.owned_game_keys ?? 0;
        if (spentEl) spentEl.textContent = money(data.total_spent ?? 0);
      })
      .catch(() => {});
  }

  function mountHeaderWidgets() {
    const container = document.querySelector('.header-actions');
    if (!container) return;

    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const sellerSlot = document.querySelector('#header-seller-slot');
    const accountSlot = document.querySelector('#header-account-slot');

    if (sellerSlot) {
      sellerSlot.innerHTML = getSellerPopoverMarkup(user);
    } else if (!document.querySelector('#seller-popover-wrap')) {
      const authBtn = container.querySelector('#header-auth-btn');
      const wrap = document.createElement('div');
      wrap.innerHTML = getSellerPopoverMarkup(user);
      if (authBtn) container.insertBefore(wrap.firstElementChild, authBtn);
      else container.appendChild(wrap.firstElementChild);
    }

    if (token && user) {
      if (accountSlot) {
        accountSlot.innerHTML = getAccountPopoverMarkup(user);
      } else {
        const authBtn = container.querySelector('#header-auth-btn');
        const wrap = document.createElement('div');
        wrap.innerHTML = getAccountPopoverMarkup(user);
        if (authBtn) {
          authBtn.replaceWith(wrap.firstElementChild);
        } else if (!document.querySelector('#account-popover-wrap')) {
          container.appendChild(wrap.firstElementChild);
        }
      }
      if (user.role === 'CUSTOMER') {
        hydrateCustomerPopoverStats();
        refreshEwallets();
      }
    }

    bindPopoverToggle('#seller-trigger-btn', '#seller-popover');
    bindPopoverToggle('#account-trigger-btn', '#account-popover');

    document.addEventListener('click', (event) => {
      const openBtn = event.target.closest('[data-open-wallet]');
      if (openBtn) {
        event.preventDefault();
        openEwalletModal(openBtn.dataset.openWallet);
        return;
      }
      if (!event.target.closest('.mkt-popover-wrap')) {
        closeAllPopovers();
      }
    });

    document.querySelector('#pop-logout-btn')?.addEventListener('click', () => {
      if (typeof logout === 'function') {
        logout();
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = p('pages/auth/login.html');
      }
    });
  }

  mountHeaderWidgets();
})();
