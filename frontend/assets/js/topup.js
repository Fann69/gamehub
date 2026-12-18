const PAYMENT_CHANNELS = {
  QRIS: ['QRIS'],
  BANK_TRANSFER: ['BCA', 'BRI', 'BNI', 'Mandiri'],
  E_WALLET: ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja']
};

const topupThemeMap = {
  'mobile-legends': { bg: 'linear-gradient(135deg,#1d4ed8,#0ea5e9)', abbr: 'MLBB' },
  'free-fire': { bg: 'linear-gradient(135deg,#ea580c,#f59e0b)', abbr: 'FF' },
  'genshin-impact': { bg: 'linear-gradient(135deg,#4f46e5,#38bdf8)', abbr: 'GI' },
  valorant: { bg: 'linear-gradient(135deg,#e11d48,#fb7185)', abbr: 'VAL' },
  'pubg-mobile': { bg: 'linear-gradient(135deg,#b45309,#facc15)', abbr: 'PUBG' },
  roblox: { bg: 'linear-gradient(135deg,#0f172a,#475569)', abbr: 'RBLX' },
  'honkai-star-rail': { bg: 'linear-gradient(135deg,#312e81,#818cf8)', abbr: 'HSR' },
  'steam-wallet-idr': { bg: 'linear-gradient(135deg,#0b2152,#2563eb)', abbr: 'STM' },
  'honor-of-kings': { bg: 'linear-gradient(135deg,#b91c1c,#f59e0b)', abbr: 'HOK' },
  'cod-mobile': { bg: 'linear-gradient(135deg,#1e293b,#64748b)', abbr: 'CODM' }
};

let gamesList = [];
let currentGame = null;
let currentPackages = [];
let selectedPackage = null;
let selectedMethod = 'QRIS';
let selectedChannel = 'QRIS';
let createdOrder = null;
let alphaFilter = '';
let linkedEwallets = [];

const resolveImageUrl = (img) => {
  if (!img) return '';
  if (img.startsWith('http://') || img.startsWith('https://')) return img;
  return img.startsWith('/') ? `../..${img}` : img;
};

const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const money = (v) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(v || 0)).replace(/\s/g, ' ');

function showNotice(text, isError = false) {
  const el = document.querySelector('#topup-notice');
  if (!el) return;
  el.textContent = text;
  el.className = `topup-notice show ${isError ? 'error' : 'success'}`;
}

function clearNotice() {
  const el = document.querySelector('#topup-notice');
  if (el) el.className = 'topup-notice';
}

function hydrateHeader() {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  const authBtn = document.querySelector('#header-auth-btn');
  if (token && user && authBtn) {
    authBtn.href = user.role === 'SUPERADMIN'
      ? '../superadmin/dashboard.html'
      : user.role === 'STORE_ADMIN'
        ? '../admin/dashboard.html'
        : '../customer/dashboard.html';
    authBtn.textContent = user.name ? user.name.split(' ')[0] : 'Dashboard';
  }
  if (token && user?.role === 'CUSTOMER') {
    apiFetch('/cart/count').then((r) => { const el = document.querySelector('#cart-count'); if (el) el.textContent = r.data?.total_items ?? 0; }).catch(() => {});
    apiFetch('/customer/ewallets').then((r) => { linkedEwallets = r.data || []; renderPaymentDestination(); }).catch(() => {});
  }
}

function getServerValue() {
  if (!currentGame?.requires_server) return '';
  if (currentGame.server_options?.length) {
    return document.querySelector('#server-id-select').value.trim();
  }
  return document.querySelector('#server-id-input').value.trim();
}

function updateSummary() {
  const uid = document.querySelector('#game-user-id').value.trim();
  const srv = getServerValue();
  const accText = uid ? (srv ? `${uid} (${srv})` : uid) : '-';

  document.querySelector('#sum-game').textContent = currentGame?.name || '-';
  document.querySelector('#sum-account').textContent = accText;
  document.querySelector('#sum-package').textContent = selectedPackage ? selectedPackage.package_name : 'Belum dipilih';
  document.querySelector('#sum-store').textContent = selectedPackage ? `✓ ${selectedPackage.store_name}` : '-';
  document.querySelector('#sum-payment').textContent = `${selectedMethod} · ${selectedChannel}`;
  document.querySelector('#sum-total').textContent = selectedPackage ? money(selectedPackage.final_price) : 'Rp 0';

  renderPaymentDestination();
}

function renderPaymentDestination() {
  const box = document.querySelector('#payment-destination');
  if (!box) return;
  if (!selectedPackage) {
    box.innerHTML = 'Pilih nominal top up terlebih dahulu untuk melihat detail pembayaran toko.';
    return;
  }

  const store = selectedPackage;
  if (selectedMethod === 'BANK_TRANSFER') {
    box.innerHTML = `<strong>Tujuan Transfer (${esc(store.store_name)} · ${esc(selectedChannel)})</strong><br>${esc(store.bank_name || selectedChannel)}: <strong>${esc(store.bank_account || 'Hubungi admin toko / verifikasi otomatis demo')}</strong><br>a.n. ${esc(store.bank_account_name || store.store_name)}`;
  } else if (selectedMethod === 'E_WALLET') {
    const matched = linkedEwallets.find((w) => String(w.provider).toUpperCase() === String(selectedChannel).toUpperCase());
    const walletHint = matched
      ? `<div style="margin-top:8px;padding:7px 10px;border-radius:7px;background:#dcfce7;color:#166534;font-size:12.5px;font-weight:700">✓ Akun ${esc(selectedChannel)} Anda terhubung (${esc(matched.account_number_masked)})</div>`
      : `<div style="margin-top:8px;font-size:12px;color:#475569">Punya akun ${esc(selectedChannel)}? <button type="button" data-open-wallet="${esc(selectedChannel.toUpperCase())}" style="border:0;background:none;padding:0;color:#1d4ed8;font-weight:700;cursor:pointer">Hubungkan sekarang →</button></div>`;
    box.innerHTML = `<strong>Tujuan E-Wallet (${esc(store.store_name)} · ${esc(selectedChannel)})</strong><br>${esc(store.ewallet_name || selectedChannel)}: <strong>${esc(store.ewallet_account || 'Nomor terdaftar toko')}</strong>${walletHint}`;
  } else {
    box.innerHTML = store.qris_image
      ? `<strong>QRIS ${esc(store.store_name)}</strong><br><img src="${esc(store.qris_image)}" alt="QRIS Toko" style="max-width:180px;margin-top:8px;border-radius:8px">`
      : `<strong>QRIS ${esc(store.store_name)}</strong><br>Scan QRIS pada tagihan order dan tekan <em>Saya Sudah Melakukan Pembayaran</em> setelah transfer.`;
  }
}

function renderChannelChips() {
  const container = document.querySelector('#channel-chips');
  const channels = PAYMENT_CHANNELS[selectedMethod] || ['QRIS'];
  if (!channels.includes(selectedChannel)) {
    selectedChannel = channels[0];
  }
  container.innerHTML = channels.map((ch) => (
    `<button type="button" class="channel-chip ${ch === selectedChannel ? 'active' : ''}" data-channel="${esc(ch)}">${esc(ch)}</button>`
  )).join('');
}

function renderPackages() {
  const grid = document.querySelector('#package-grid');
  const storeFilter = document.querySelector('#store-filter').value;
  const filtered = storeFilter
    ? currentPackages.filter((pkg) => String(pkg.tenant_id) === String(storeFilter))
    : currentPackages;

  if (!filtered.length) {
    grid.innerHTML = '<div class="empty">Belum ada paket nominal tersedia untuk game ini.</div>';
    selectedPackage = null;
    updateSummary();
    return;
  }

  if (!selectedPackage || !filtered.some((pkg) => pkg.id === selectedPackage.id)) {
    selectedPackage = filtered[0];
  }

  grid.innerHTML = filtered.map((pkg) => `
    <button type="button" class="package-card ${selectedPackage?.id === pkg.id ? 'selected' : ''}" data-pkg-id="${pkg.id}">
      <div class="pkg-top">
        <span class="pkg-name">${esc(pkg.package_name)}</span>
        ${pkg.discount > 0 ? `<span class="pkg-disc">-${pkg.discount}%</span>` : ''}
      </div>
      <span class="pkg-store">✓ ${esc(pkg.store_name)}</span>
      <span class="pkg-speed">⚡ ${esc(pkg.process_time)}</span>
      <div class="pkg-price-row">
        <span class="pkg-price">${money(pkg.final_price)}</span>
        ${pkg.discount > 0 ? `<span class="pkg-old">${money(pkg.price)}</span>` : ''}
      </div>
    </button>
  `).join('');

  updateSummary();
}

function renderAlphaBar() {
  const bar = document.querySelector('#alpha-bar');
  if (!bar) return;
  const letters = ['ALL', 'C', 'G', 'H', 'M', 'P', 'R', 'S', 'V'];
  bar.innerHTML = letters.map((l) => {
    const val = l === 'ALL' ? '' : l;
    return `<button type="button" class="alpha-btn ${alphaFilter === val ? 'active' : ''}" data-alpha="${val}">${l === 'ALL' ? 'Semua' : l}</button>`;
  }).join('');
}

function renderGameStrip(filterText = '') {
  const strip = document.querySelector('#topup-game-strip');
  const q = filterText.trim().toLowerCase();
  const visible = gamesList.filter((g) => {
    const matchSearch = !q || g.name.toLowerCase().includes(q) || (g.publisher || '').toLowerCase().includes(q);
    const matchAlpha = !alphaFilter || g.name.toUpperCase().startsWith(alphaFilter);
    return matchSearch && matchAlpha;
  });

  if (!visible.length) {
    strip.innerHTML = '<div class="empty">Game top up tidak ditemukan.</div>';
    return;
  }

  strip.innerHTML = visible.map((g) => {
    const theme = topupThemeMap[g.slug] || { bg: 'linear-gradient(135deg,#1745a3,#2985f2)', abbr: g.name.slice(0, 3).toUpperCase() };
    const isActive = currentGame && currentGame.id === g.id;
    const imgSrc = resolveImageUrl(g.image);
    return `
      <button type="button" class="topup-pill ${isActive ? 'active' : ''}" data-game-slug="${esc(g.slug)}">
        <div class="topup-pill-icon" style="background:${theme.bg}">
          ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(g.name)}" onerror="this.remove()">` : esc(theme.abbr)}
        </div>
        <span>${esc(g.name)}</span>
      </button>
    `;
  }).join('');
}

async function selectGame(slugOrId) {
  clearNotice();
  document.querySelector('#order-receipt').hidden = true;
  createdOrder = null;

  try {
    const res = await apiFetch(`/public/topup/games/${encodeURIComponent(slugOrId)}`);
    currentGame = res.data.game;
    currentPackages = res.data.packages || [];
    selectedPackage = currentPackages[0] || null;

    const url = new URL(window.location.href);
    url.searchParams.set('game', currentGame.slug);
    window.history.replaceState({}, '', url);

    const theme = topupThemeMap[currentGame.slug] || { bg: 'linear-gradient(135deg,#1745a3,#2985f2)', abbr: '⚡' };
    document.title = `Top Up ${currentGame.name} | GameHub`;
    document.querySelector('#breadcrumb-game-name').textContent = currentGame.name;
    document.querySelector('#game-title').textContent = `Top Up ${currentGame.name}`;
    document.querySelector('#game-publisher-currency').textContent = `${currentGame.publisher || 'Official'} · ${currentGame.currency_name}`;
    const iconEl = document.querySelector('#game-banner-icon');
    const bannerImg = resolveImageUrl(currentGame.image);
    iconEl.innerHTML = bannerImg
      ? `<img src="${esc(bannerImg)}" alt="${esc(currentGame.name)}" onerror="this.remove()">`
      : esc(theme.abbr);
    iconEl.style.background = theme.bg;

    document.querySelector('#user-id-label').textContent = currentGame.user_id_label || 'User ID';
    document.querySelector('#game-user-id').placeholder = `Masukkan ${currentGame.user_id_label || 'User ID'}`;
    document.querySelector('#account-instructions').textContent = currentGame.instructions || 'Pastikan ID akun sudah benar sebelum melakukan pembayaran.';

    const serverGroup = document.querySelector('#server-field-group');
    const serverInput = document.querySelector('#server-id-input');
    const serverSelect = document.querySelector('#server-id-select');
    if (currentGame.requires_server) {
      serverGroup.hidden = false;
      document.querySelector('#server-id-label').textContent = currentGame.server_label || 'Zone / Server';
      if (currentGame.server_options?.length) {
        serverInput.hidden = true;
        serverSelect.hidden = false;
        serverSelect.innerHTML = currentGame.server_options.map((opt) => `<option value="${esc(opt)}">${esc(opt)}</option>`).join('');
      } else {
        serverInput.hidden = false;
        serverSelect.hidden = true;
        serverInput.value = '';
        serverInput.placeholder = `Masukkan ${currentGame.server_label || 'Zone ID'}`;
      }
    } else {
      serverGroup.hidden = true;
      serverInput.value = '';
    }

    const storeMap = new Map();
    currentPackages.forEach((p) => storeMap.set(String(p.tenant_id), p.store_name));
    const storeFilterEl = document.querySelector('#store-filter');
    storeFilterEl.innerHTML = `<option value="">Semua Toko (${storeMap.size})</option>${Array.from(storeMap.entries()).map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')}`;

    renderGameStrip(document.querySelector('#explorer-search-input')?.value || document.querySelector('#topup-game-search').value);
    renderPackages();
  } catch (error) {
    showNotice(error.message || 'Gagal memuat detail game top up.', true);
  }
}

async function submitTopupOrder() {
  clearNotice();
  if (!localStorage.getItem('token')) {
    localStorage.setItem('login_redirect', window.location.href);
    window.location.href = '../auth/login.html';
    return;
  }
  if (!selectedPackage) {
    showNotice('Silakan pilih paket nominal top up terlebih dahulu.', true);
    return;
  }
  const gameUserId = document.querySelector('#game-user-id').value.trim();
  const serverId = getServerValue();
  const nicknameNote = document.querySelector('#nickname-note').value.trim();
  if (!gameUserId) {
    showNotice(`${currentGame?.user_id_label || 'User ID'} wajib diisi.`, true);
    document.querySelector('#game-user-id').focus();
    return;
  }
  if (currentGame?.requires_server && !serverId) {
    showNotice(`${currentGame?.server_label || 'Server / Zone ID'} wajib diisi.`, true);
    return;
  }

  const btn = document.querySelector('#submit-topup-btn');
  btn.disabled = true;
  try {
    const me = await apiFetch('/auth/me');
    if (me.user?.role !== 'CUSTOMER') {
      showNotice('Hanya akun pembeli (Customer) yang dapat melakukan Top Up.', true);
      btn.disabled = false;
      return;
    }

    const res = await apiFetch('/topup/orders', {
      method: 'POST',
      body: JSON.stringify({
        package_id: selectedPackage.id,
        game_user_id: gameUserId,
        server_id: serverId || null,
        nickname_note: nicknameNote || null,
        payment_method: selectedMethod,
        payment_channel: selectedChannel
      })
    });

    createdOrder = res.data;
    showNotice(`Order ${createdOrder.order_number} berhasil dibuat!`, false);
    const receipt = document.querySelector('#order-receipt');
    document.querySelector('#receipt-desc').innerHTML = `
      Order <strong>${esc(createdOrder.order_number)}</strong> untuk <strong>${esc(createdOrder.game_name)} (${esc(createdOrder.package_name)})</strong> senilai <strong>${money(createdOrder.amount)}</strong> siap dibayar melalui <strong>${esc(createdOrder.payment_method)} · ${esc(createdOrder.payment_channel)}</strong>.
    `;
    const confirmBtn = document.querySelector('#confirm-paid-btn');
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'Saya Sudah Melakukan Pembayaran';
    receipt.hidden = false;
  } catch (error) {
    showNotice(error.message || 'Gagal membuat order top up.', true);
  } finally {
    btn.disabled = false;
  }
}

document.querySelector('#confirm-paid-btn')?.addEventListener('click', async () => {
  if (!createdOrder) return;
  const btn = document.querySelector('#confirm-paid-btn');
  btn.disabled = true;
  try {
    const res = await apiFetch(`/topup/orders/${createdOrder.id}/confirm-submitted`, { method: 'POST' });
    btn.textContent = '✓ Konfirmasi Pembayaran Terkirim';
    showNotice(res.message || 'Konfirmasi pembayaran dikirim. Menunggu verifikasi admin toko.');
  } catch (error) {
    btn.disabled = false;
    showNotice(error.message || 'Gagal mengirim konfirmasi pembayaran.', true);
  }
});

document.querySelector('#topup-game-strip').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-game-slug]');
  if (btn) selectGame(btn.dataset.gameSlug);
});

document.querySelector('#package-grid').addEventListener('click', (e) => {
  const card = e.target.closest('[data-pkg-id]');
  if (!card) return;
  selectedPackage = currentPackages.find((p) => p.id === Number(card.dataset.pkgId)) || null;
  renderPackages();
});

document.querySelector('#store-filter').addEventListener('change', renderPackages);
document.querySelector('#game-user-id').addEventListener('input', updateSummary);
document.querySelector('#server-id-input').addEventListener('input', updateSummary);
document.querySelector('#server-id-select').addEventListener('change', updateSummary);

document.querySelector('#payment-methods').addEventListener('change', (e) => {
  const radio = e.target.closest('input[name="payment_method"]');
  if (!radio) return;
  selectedMethod = radio.value;
  document.querySelectorAll('.method-card').forEach((card) => card.classList.toggle('selected', card.contains(radio)));
  renderChannelChips();
  updateSummary();
});

document.querySelector('#channel-chips').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-channel]');
  if (!chip) return;
  selectedChannel = chip.dataset.channel;
  renderChannelChips();
  updateSummary();
});

document.querySelector('#topup-game-search').addEventListener('input', (e) => {
  const exp = document.querySelector('#explorer-search-input');
  if (exp) exp.value = e.target.value;
  renderGameStrip(e.target.value);
});
document.querySelector('#explorer-search-input')?.addEventListener('input', (e) => {
  document.querySelector('#topup-game-search').value = e.target.value;
  renderGameStrip(e.target.value);
});
document.querySelector('#alpha-bar')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-alpha]');
  if (!btn) return;
  alphaFilter = btn.dataset.alpha;
  renderAlphaBar();
  renderGameStrip(document.querySelector('#explorer-search-input')?.value || '');
});
document.querySelector('#topup-search-btn').addEventListener('click', () => renderGameStrip(document.querySelector('#topup-game-search').value));
document.querySelector('#submit-topup-btn').addEventListener('click', submitTopupOrder);

async function boot() {
  hydrateHeader();
  renderChannelChips();
  renderAlphaBar();
  try {
    const res = await apiFetch('/public/topup/games');
    gamesList = res.data || [];
    if (!gamesList.length) {
      document.querySelector('#topup-game-strip').innerHTML = '<div class="empty">Belum ada layanan top up.</div>';
      return;
    }
    const requestedGame = new URLSearchParams(window.location.search).get('game');
    const initial = gamesList.find((g) => g.slug === requestedGame || String(g.id) === requestedGame) || gamesList[0];
    await selectGame(initial.slug);
  } catch (error) {
    showNotice(error.message || 'Gagal memuat layanan Top Up Game.', true);
  }
}

window.addEventListener('ewallets:updated', (event) => {
  linkedEwallets = event.detail || [];
  renderPaymentDestination();
});

boot();
