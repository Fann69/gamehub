const list = document.querySelector('#game-list');
let games = [];
let page = 1;
let totalPages = 1;
let timer;
const urlParams = new URLSearchParams(window.location.search);
const storeFilter = urlParams.get('tenant_id');
let categoryFilter = urlParams.get('category_id') || '';

const gameCoverUrls = {
  minecraft: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co49x5.jpg',
  'the-witcher-3-wild-hunt': 'https://cdn.cloudflare.steamstatic.com/steam/apps/292030/library_600x900_2x.jpg',
  'civilization-vi': 'https://cdn.cloudflare.steamstatic.com/steam/apps/289070/library_600x900_2x.jpg',
  'cyberpunk-2077': 'https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/library_600x900_2x.jpg',
  'ea-sports-fc-25': 'https://cdn.cloudflare.steamstatic.com/steam/apps/2669320/library_600x900_2x.jpg',
  'resident-evil-4': 'https://cdn.cloudflare.steamstatic.com/steam/apps/2050650/library_600x900_2x.jpg',
  'cities-skylines': 'https://cdn.cloudflare.steamstatic.com/steam/apps/255710/library_600x900_2x.jpg',
  'god-of-war-ragnarok': 'https://cdn.cloudflare.steamstatic.com/steam/apps/2322010/library_600x900_2x.jpg',
  'sea-of-thieves': 'https://cdn.cloudflare.steamstatic.com/steam/apps/1172620/library_600x900_2x.jpg'
};

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
const money = value => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0).replace(/\s/g, ' ');
const showCatalogMessage = (text, isError = false) => { const element = document.querySelector('#message'); element.textContent = text; element.className = `message${isError ? ' error' : ''}`; };
const getGameCover = game => game.image || gameCoverUrls[game.slug];
const redirectToLogin = () => {
  localStorage.setItem('login_redirect', window.location.href);
  window.location.href = '../auth/login.html';
};

function hydrateHeaderUser() {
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
  if (token && user) {
    apiFetch('/notifications/unread-count').then((r) => { const el = document.querySelector('#header-notif-count'); if (el) el.textContent = r.data?.count ?? 0; }).catch(() => {});
    if (user.role === 'CUSTOMER') {
      apiFetch('/wishlist/count').then((r) => { const el = document.querySelector('#header-wishlist-count'); if (el) el.textContent = r.data?.count ?? 0; }).catch(() => {});
    }
  }
}

async function updateCartBadge() {
  const badge = document.querySelector('#cart-count');
  if (!badge || !localStorage.getItem('token')) return;
  try { const result = await apiFetch('/cart/count'); badge.textContent = result.data.total_items; } catch (error) { badge.textContent = '0'; }
}

async function loadPublicCategories() {
  try {
    const res = await apiFetch('/public/categories');
    const categories = res.data || [];
    const select = document.querySelector('#category-filter');
    const bar = document.querySelector('#public-category-bar');

    if (select) {
      select.innerHTML = `<option value="">Semua Kategori</option>${categories.map((cat) => `<option value="${cat.id}">${escapeHtml(cat.name)}</option>`).join('')}`;
      select.value = categoryFilter;
    }

    if (bar) {
      bar.innerHTML = `<a href="topup.html">⚡ Top Up Game</a><a class="${!categoryFilter ? 'active' : ''}" href="games.html">Semua Game</a>${categories.slice(0, 7).map((cat) => (
        `<a class="${String(cat.id) === String(categoryFilter) ? 'active' : ''}" href="games.html?category_id=${cat.id}">${escapeHtml(cat.name)}</a>`
      )).join('')}<a href="../customer/stores.html">Toko Pilihan</a>`;
    }
  } catch (error) {
    // Ignore category filter load error
  }
}

async function addToCart(gameId, gameName) {
  if (!localStorage.getItem('token')) { redirectToLogin(); return; }
  try {
    const user = await apiFetch('/auth/me');
    if (user.user?.role !== 'CUSTOMER') { showCatalogMessage('Hanya customer yang dapat menggunakan keranjang.', true); return; }
    await apiFetch('/cart/items', { method: 'POST', body: JSON.stringify({ game_id: gameId, quantity: 1 }) });
    showCatalogMessage(`${gameName} berhasil ditambahkan ke keranjang.`);
    await updateCartBadge();
  } catch (error) { showCatalogMessage(error.message || 'Gagal menambahkan game ke keranjang.', true); }
}

async function toggleCatalogWishlist(gameId, gameName, button) {
  if (!localStorage.getItem('token')) { redirectToLogin(); return; }
  try {
    const user = await apiFetch('/auth/me');
    if (user.user?.role !== 'CUSTOMER') { showCatalogMessage('Wishlist hanya tersedia untuk customer.', true); return; }
    const check = await apiFetch(`/wishlist/check/${gameId}`);
    const exists = Boolean(check.data?.is_wishlisted);
    await apiFetch(exists ? `/wishlist/${gameId}` : '/wishlist', {
      method: exists ? 'DELETE' : 'POST',
      body: exists ? undefined : JSON.stringify({ game_id: gameId })
    });
    if (button) button.textContent = exists ? '♡' : '♥';
    showCatalogMessage(exists ? `${gameName} dihapus dari wishlist.` : `${gameName} disimpan ke wishlist.`);
    apiFetch('/wishlist/count').then((r) => { const el = document.querySelector('#header-wishlist-count'); if (el) el.textContent = r.data?.count ?? 0; }).catch(() => {});
  } catch (error) { showCatalogMessage(error.message || 'Gagal memperbarui wishlist.', true); }
}

function renderGames() {
  const cards = games.map(game => {
    const finalPrice = Math.round(Number(game.price) * (1 - Number(game.discount) / 100));
    const cover = getGameCover(game);
    return `<article class="game-card"><div class="product-thumb-wrap"><a class="game-image" href="game-detail.html?id=${game.id}">${cover ? `<img src="${escapeHtml(cover)}" alt="Cover ${escapeHtml(game.name)}" onerror="this.parentElement.classList.add('image-fallback');this.remove()">` : escapeHtml(game.name.charAt(0))}<span class="instant-pill">⚡ Instan</span></a><button class="wishlist-card-btn" type="button" data-wish-id="${game.id}" data-wish-name="${escapeHtml(game.name)}" title="Wishlist">♡</button></div><div class="game-card-body"><h3><a href="game-detail.html?id=${game.id}">${escapeHtml(game.name)}</a></h3><p>✓ ${escapeHtml(game.store_name)} · ${escapeHtml(game.category_name)}</p><p>${escapeHtml(game.platform || 'Platform tidak ditentukan')} · Stok ${game.stock}</p><p class="game-rating">${game.average_rating ? `★★★★★ ${game.average_rating} · ${game.total_reviews} review` : 'Belum ada review'}</p><div class="game-price">${game.discount ? `<del>${money(game.price)}</del>` : ''}${money(finalPrice)}${game.discount ? `<span class="discount">-${game.discount}%</span>` : ''}</div><div class="card-actions"><a class="button" href="game-detail.html?id=${game.id}">Detail</a><button class="button button-primary" data-cart-id="${game.id}" data-cart-name="${escapeHtml(game.name)}">+ Keranjang</button></div></div></article>`;
  }).join('');
  list.innerHTML = games.length ? cards : '<div class="empty">Belum ada game aktif yang sesuai filter.</div>';
  document.querySelector('#page-label').textContent = `Halaman ${page} dari ${totalPages}`;
  document.querySelector('#previous').disabled = page <= 1;
  document.querySelector('#next').disabled = page >= totalPages;
}

async function loadGames() {
  list.innerHTML = '<div class="loading">Memuat katalog...</div>';
  const query = new URLSearchParams({
    page,
    limit: 12,
    search: document.querySelector('#search').value,
    platform: document.querySelector('#platform').value,
    min_price: document.querySelector('#min-price').value,
    max_price: document.querySelector('#max-price').value,
    sort: document.querySelector('#sort').value
  });
  if (storeFilter) query.set('tenant_id', storeFilter);
  if (categoryFilter) query.set('category_id', categoryFilter);

  try {
    const result = await apiFetch(`/public/games?${query}`);
    games = result.data || [];
    totalPages = Math.max(1, result.pagination?.totalPages || 1);
    renderGames();
    await updateCartBadge();
  } catch (error) {
    list.innerHTML = '<div class="empty">Katalog game belum dapat dimuat.</div>';
    showCatalogMessage(error.message || 'Gagal memuat katalog game. Silakan coba lagi.', true);
  }
}

function showDetail(game) {
  document.querySelector('#detail-title').textContent = game.name;
  document.querySelector('#detail-content').innerHTML = `<span>Toko</span><strong>${escapeHtml(game.store_name)}</strong><span>Kategori</span><strong>${escapeHtml(game.category_name)}</strong><span>Rating</span><strong>${game.average_rating ? `★★★★★ ${game.average_rating} (${game.total_reviews} review)` : 'Belum ada review'}</strong><span>Developer</span><strong>${escapeHtml(game.developer || '-')}</strong><span>Publisher</span><strong>${escapeHtml(game.publisher || '-')}</strong><span>Platform</span><strong>${escapeHtml(game.platform || '-')}</strong><span>Harga</span><strong>${money(game.price)} (${game.discount}% diskon)</strong><span>Harga final</span><strong>${money(Math.round(Number(game.price) * (1 - Number(game.discount) / 100)))}</strong><span>Stock</span><strong>${game.stock > 0 ? 'Tersedia' : 'Habis'}</strong><span>Deskripsi</span><strong>${escapeHtml(game.description || '-')}</strong><a class="button" href="game-detail.html?id=${game.id}">Buka Review</a><button class="button button-primary" id="detail-add-cart">+ Keranjang</button>`;
  document.querySelector('#detail-add-cart').addEventListener('click', () => addToCart(game.id, game.name));
  document.querySelector('#detail-dialog').showModal();
}

const initialSearch = urlParams.get('search');
if (initialSearch) {
  const searchInput = document.querySelector('#search');
  const headerSearchInput = document.querySelector('#header-search-input');
  if (searchInput) searchInput.value = initialSearch;
  if (headerSearchInput) headerSearchInput.value = initialSearch;
}

const headerSearchInput = document.querySelector('#header-search-input');
const headerSearchBtn = document.querySelector('#header-search-btn');
const syncHeaderSearch = () => {
  if (!headerSearchInput) return;
  document.querySelector('#search').value = headerSearchInput.value;
  page = 1;
  loadGames();
};
headerSearchBtn?.addEventListener('click', syncHeaderSearch);
headerSearchInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    syncHeaderSearch();
  }
});

document.querySelector('#category-filter')?.addEventListener('change', (event) => {
  categoryFilter = event.target.value;
  page = 1;
  loadGames();
});

document.querySelector('#reset-filters')?.addEventListener('click', () => {
  ['search', 'platform', 'min-price', 'max-price'].forEach((id) => { const el = document.querySelector(`#${id}`); if (el) el.value = ''; });
  if (headerSearchInput) headerSearchInput.value = '';
  categoryFilter = '';
  const catSel = document.querySelector('#category-filter');
  if (catSel) catSel.value = '';
  const sortSel = document.querySelector('#sort');
  if (sortSel) sortSel.value = 'newest';
  page = 1;
  loadGames();
});

list.addEventListener('click', event => { const detailButton = event.target.closest('[data-detail-id]'); const cartButton = event.target.closest('[data-cart-id]'); const wishButton = event.target.closest('[data-wish-id]'); if (detailButton) showDetail(games.find(game => game.id === Number(detailButton.dataset.detailId))); if (cartButton) addToCart(Number(cartButton.dataset.cartId), cartButton.dataset.cartName); if (wishButton) toggleCatalogWishlist(Number(wishButton.dataset.wishId), wishButton.dataset.wishName, wishButton); });
['search', 'platform', 'min-price', 'max-price', 'sort'].forEach(id => document.querySelector(`#${id}`).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { page = 1; loadGames(); }, 250); }));
document.querySelector('#previous').onclick = () => { page -= 1; loadGames(); };
document.querySelector('#next').onclick = () => { page += 1; loadGames(); };

hydrateHeaderUser();
loadPublicCategories();
loadGames();
