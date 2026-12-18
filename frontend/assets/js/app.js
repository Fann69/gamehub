const menuToggle = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');
const apiStatus = document.querySelector('#api-status');
const categoryTrigger = document.querySelector('#category-trigger');
const categoryDropdown = document.querySelector('#category-dropdown');
const categoryBarLinks = document.querySelector('#category-bar-links');
const homeCategories = document.querySelector('#home-categories');
const homeTopupGrid = document.querySelector('#home-topup-grid');
const heroPromoGrid = document.querySelector('#hero-promo-grid');
const quickGameTiles = document.querySelector('#quick-game-tiles');
const homePromoGames = document.querySelector('#home-promo-games');
const homeGamesGrid = document.querySelector('#home-games-grid');
const homeStoresGrid = document.querySelector('#home-stores-grid');
const headerAuthBtn = document.querySelector('#header-auth-btn');
const headerCartCount = document.querySelector('#header-cart-count');
const headerWishlistCount = document.querySelector('#header-wishlist-count');
const headerNotifCount = document.querySelector('#header-notif-count');
const homeToast = document.querySelector('#home-toast');
const flashCountdown = document.querySelector('#flash-countdown');
const filterTabs = document.querySelector('#home-filter-tabs');

let allGames = [];
let toastTimer;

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

const categoryIcons = {
  action: '⚔️',
  adventure: '🧭',
  rpg: '🐉',
  sports: '⚽',
  simulation: '🏙️',
  strategy: '♟️',
  horror: '👻',
  racing: '🏎️',
  fps: '🎯',
  'open-world': '🌍'
};

const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
}[ch]));

const money = (value) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0
}).format(Number(value) || 0).replace(/\s/g, ' ');

function showToast(text, isError = false) {
  if (!homeToast) return;
  homeToast.textContent = text;
  homeToast.className = `home-toast${isError ? ' error' : ''}`;
  homeToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { homeToast.hidden = true; }, 3200);
}

function finalPriceOf(game) {
  return Math.round(Number(game.price) * (1 - Number(game.discount || 0) / 100));
}

function renderProductCard(game) {
  const cover = game.image || gameCoverUrls[game.slug] || '';
  const finalPrice = finalPriceOf(game);
  return `
    <article class="product-card">
      <div class="product-thumb-wrap">
        <a class="product-thumb" href="pages/public/game-detail.html?id=${game.id}">
          ${cover ? `<img src="${esc(cover)}" alt="Cover ${esc(game.name)}" onerror="this.remove()">` : esc(game.name.charAt(0))}
          ${Number(game.discount) > 0 ? `<span class="discount-pill">-${Number(game.discount)}%</span>` : ''}
          <span class="instant-pill">⚡ Instan</span>
          <span class="stock-pill">${Number(game.stock) > 0 ? `Stok ${game.stock}` : 'Habis'}</span>
        </a>
        <button class="wishlist-float" type="button" data-wish-id="${game.id}" data-wish-name="${esc(game.name)}" title="Simpan ke Wishlist" aria-label="Simpan ${esc(game.name)} ke Wishlist">♡</button>
      </div>
      <div class="product-body">
        <div class="product-store">
          <span>✓ ${esc(game.store_name)}</span>
          <span class="product-cat">${esc(game.category_name)}</span>
        </div>
        <h3><a href="pages/public/game-detail.html?id=${game.id}">${esc(game.name)}</a></h3>
        <div class="product-rating">
          ${game.average_rating ? `★ ${game.average_rating} <span>(${game.total_reviews} ulasan)</span>` : '<span>Belum ada ulasan</span>'}
        </div>
        <div class="product-price-wrap">
          ${Number(game.discount) > 0 ? `<span class="price-old">${money(game.price)}</span>` : ''}
          <div class="price-now">${money(finalPrice)}</div>
        </div>
        <div class="product-actions">
          <a class="btn-outline" href="pages/public/game-detail.html?id=${game.id}">Detail</a>
          <button class="btn-primary" type="button" data-cart-id="${game.id}" data-cart-name="${esc(game.name)}">+ Keranjang</button>
        </div>
      </div>
    </article>
  `;
}

async function handleQuickCart(gameId, gameName) {
  if (!localStorage.getItem('token')) {
    localStorage.setItem('login_redirect', window.location.href);
    window.location.href = 'pages/auth/login.html';
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user?.role !== 'CUSTOMER') {
      showToast('Hanya akun pembeli (Customer) yang dapat memakai keranjang.', true);
      return;
    }
    await apiFetch('/cart/items', { method: 'POST', body: JSON.stringify({ game_id: gameId, quantity: 1 }) });
    showToast(`${gameName} ditambahkan ke keranjang!`);
    const res = await apiFetch('/cart/count');
    if (headerCartCount) headerCartCount.textContent = res.data?.total_items ?? 0;
  } catch (error) {
    showToast(error.message || 'Gagal menambah ke keranjang.', true);
  }
}

async function handleQuickWishlist(gameId, gameName, button) {
  if (!localStorage.getItem('token')) {
    localStorage.setItem('login_redirect', window.location.href);
    window.location.href = 'pages/auth/login.html';
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user?.role !== 'CUSTOMER') {
      showToast('Wishlist hanya tersedia untuk akun pembeli.', true);
      return;
    }
    const check = await apiFetch(`/wishlist/check/${gameId}`);
    const exists = Boolean(check.data?.is_wishlisted);
    await apiFetch(exists ? `/wishlist/${gameId}` : '/wishlist', {
      method: exists ? 'DELETE' : 'POST',
      body: exists ? undefined : JSON.stringify({ game_id: gameId })
    });
    if (button) button.textContent = exists ? '♡' : '♥';
    showToast(exists ? `${gameName} dihapus dari wishlist.` : `${gameName} disimpan ke wishlist!`);
    const countRes = await apiFetch('/wishlist/count');
    if (headerWishlistCount) headerWishlistCount.textContent = countRes.data?.count ?? 0;
  } catch (error) {
    showToast(error.message || 'Gagal memperbarui wishlist.', true);
  }
}

document.addEventListener('click', (event) => {
  const cartBtn = event.target.closest('[data-cart-id]');
  if (cartBtn) {
    handleQuickCart(Number(cartBtn.dataset.cartId), cartBtn.dataset.cartName);
    return;
  }
  const wishBtn = event.target.closest('[data-wish-id]');
  if (wishBtn) {
    handleQuickWishlist(Number(wishBtn.dataset.wishId), wishBtn.dataset.wishName, wishBtn);
  }
});

if (menuToggle && navLinks) {
  menuToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', String(isOpen));
  });
}

if (categoryTrigger && categoryDropdown) {
  categoryTrigger.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = categoryDropdown.hidden;
    categoryDropdown.hidden = !willOpen;
    categoryTrigger.setAttribute('aria-expanded', String(willOpen));
  });

  document.addEventListener('click', (event) => {
    if (!categoryDropdown.hidden && !categoryDropdown.contains(event.target) && event.target !== categoryTrigger) {
      categoryDropdown.hidden = true;
      categoryTrigger.setAttribute('aria-expanded', 'false');
    }
  });
}

function startFlashCountdown() {
  if (!flashCountdown) return;
  const update = () => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    const diff = Math.max(0, Math.floor((end - now) / 1000));
    const h = String(Math.floor(diff / 3600)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    flashCountdown.textContent = `${h} : ${m} : ${s}`;
  };
  update();
  setInterval(update, 1000);
}

function hydrateAuthHeader() {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  if (token && user && headerAuthBtn) {
    const dest = user.role === 'SUPERADMIN'
      ? 'pages/superadmin/dashboard.html'
      : user.role === 'STORE_ADMIN'
        ? 'pages/admin/dashboard.html'
        : 'pages/customer/dashboard.html';
    headerAuthBtn.href = dest;
    headerAuthBtn.textContent = user.name ? user.name.split(' ')[0] : 'Dashboard';
  }
  if (!token || !user) return;

  apiFetch('/notifications/unread-count')
    .then((res) => { if (headerNotifCount) headerNotifCount.textContent = res.data?.count ?? 0; })
    .catch(() => {});

  if (user.role === 'CUSTOMER') {
    apiFetch('/cart/count')
      .then((res) => { if (headerCartCount) headerCartCount.textContent = res.data?.total_items ?? 0; })
      .catch(() => {});
    apiFetch('/wishlist/count')
      .then((res) => { if (headerWishlistCount) headerWishlistCount.textContent = res.data?.count ?? 0; })
      .catch(() => {});
  }
}

async function checkApiStatus() {
  if (!apiStatus) return;
  try {
    const response = await fetch(`${window.API_BASE_URL || '/api'}`);
    const data = await response.json();
    if (response.ok && data.success) {
      apiStatus.textContent = '● API online';
      return;
    }
    throw new Error('API response was not successful');
  } catch (error) {
    apiStatus.textContent = '○ API offline';
    apiStatus.style.color = '#fca5a5';
  }
}

async function loadCategories() {
  try {
    const res = await apiFetch('/public/categories');
    const categories = res.data || [];
    if (!categories.length) return;

    if (categoryDropdown) {
      categoryDropdown.innerHTML = `<a href="pages/public/games.html">Semua Game</a>${categories.map((cat) => (
        `<a href="pages/public/games.html?category_id=${cat.id}">${categoryIcons[cat.slug] || '🎮'} ${esc(cat.name)}</a>`
      )).join('')}`;
    }

    if (categoryBarLinks) {
      categoryBarLinks.innerHTML = `<a href="pages/public/topup.html">⚡ Top Up Game</a><a href="pages/public/games.html">Semua Game</a>${categories.slice(0, 6).map((cat) => (
        `<a href="pages/public/games.html?category_id=${cat.id}">${esc(cat.name)}</a>`
      )).join('')}<a href="pages/customer/stores.html">Toko Pilihan</a>`;
    }

    if (homeCategories) {
      homeCategories.innerHTML = categories.slice(0, 6).map((cat) => `
        <a class="cat-card" href="pages/public/games.html?category_id=${cat.id}">
          <span class="cat-ico">${categoryIcons[cat.slug] || '🎮'}</span>
          <strong>${esc(cat.name)}</strong>
          <small>${esc(cat.description || 'Jelajahi koleksi game')}</small>
        </a>
      `).join('');
    }
  } catch (error) {
    // Keep static fallback categories
  }
}

function renderFilteredRecommendations(tab) {
  if (!homeGamesGrid || !allGames.length) return;
  let items = [...allGames];
  if (tab === 'discount') {
    const discounted = items.filter((g) => Number(g.discount) > 0);
    items = discounted.length ? discounted : items;
  } else if (tab === 'cheapest') {
    items.sort((a, b) => finalPriceOf(a) - finalPriceOf(b));
  } else if (tab === 'top') {
    items.sort((a, b) => (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0));
  }
  homeGamesGrid.innerHTML = items.slice(0, 8).map(renderProductCard).join('');
}

if (filterTabs) {
  filterTabs.addEventListener('click', (event) => {
    const btn = event.target.closest('.tab-btn');
    if (!btn) return;
    filterTabs.querySelectorAll('.tab-btn').forEach((el) => el.classList.remove('active'));
    btn.classList.add('active');
    renderFilteredRecommendations(btn.dataset.tab);
  });
}

async function loadFeaturedGames() {
  try {
    const res = await apiFetch('/public/games?limit=12&sort=newest');
    allGames = res.data || [];
    if (!allGames.length) {
      if (homeGamesGrid) homeGamesGrid.innerHTML = '<div class="loading-box">Belum ada game aktif di katalog.</div>';
      return;
    }

    if (heroPromoGrid) {
      const ctaLabels = ['Explore', 'Cek Sekarang!', 'Top Pilihan', 'Beli Sekarang!'];
      heroPromoGrid.innerHTML = allGames.slice(0, 4).map((game, index) => {
        const cover = game.image || gameCoverUrls[game.slug] || '';
        const badgeText = Number(game.discount) > 0
          ? `Diskon ${Number(game.discount)}%`
          : index === 0 ? 'Special Event' : index === 2 ? 'Best Seller' : 'Ready Key';
        return `
          <article class="promo-card">
            ${cover ? `<img src="${esc(cover)}" alt="${esc(game.name)}">` : ''}
            <div class="promo-overlay">
              <div class="promo-top">
                <span class="promo-store">${esc(game.store_name)}</span>
                <h3>${esc(game.name)}</h3>
              </div>
              <div class="promo-bottom">
                <span class="promo-badge">${esc(badgeText)}</span>
                <a class="promo-cta" href="pages/public/game-detail.html?id=${game.id}">${ctaLabels[index] || 'Lihat Game'}</a>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }

    if (quickGameTiles) {
      quickGameTiles.innerHTML = allGames.slice(0, 9).map((game) => {
        const cover = game.image || gameCoverUrls[game.slug] || '';
        return `
          <a class="game-tile" href="pages/public/game-detail.html?id=${game.id}">
            <div class="game-tile-thumb">
              ${cover ? `<img src="${esc(cover)}" alt="${esc(game.name)}" onerror="this.remove()">` : esc(game.name.charAt(0))}
            </div>
            <span>${esc(game.name)}</span>
          </a>
        `;
      }).join('');
    }

    if (homePromoGames) {
      const discounted = allGames.filter((game) => Number(game.discount) > 0);
      const promoList = (discounted.length ? discounted : allGames).slice(0, 4);
      homePromoGames.innerHTML = promoList.map(renderProductCard).join('');
    }

    renderFilteredRecommendations('all');
  } catch (error) {
    if (homeGamesGrid) homeGamesGrid.innerHTML = '<div class="loading-box">Gagal memuat katalog game.</div>';
  }
}

async function loadStores() {
  if (!homeStoresGrid) return;
  try {
    const res = await apiFetch('/public/tenants');
    const stores = res.data || [];
    if (!stores.length) return;
    const avatarClasses = ['', 'avatar-amber', 'avatar-sky'];
    homeStoresGrid.innerHTML = stores.slice(0, 6).map((store, idx) => `
      <article class="store-card">
        <div class="store-avatar ${avatarClasses[idx % avatarClasses.length]}">${esc(store.store_name.charAt(0).toUpperCase())}</div>
        <div class="store-info">
          <h3>✓ ${esc(store.store_name)}</h3>
          <p>${esc(store.description || 'Toko game digital pilihan.')}</p>
          <span class="store-meta">📍 ${esc(store.address || 'Indonesia')}</span>
        </div>
        <a class="store-link" href="pages/public/games.html?tenant_id=${store.id}">Kunjungi →</a>
      </article>
    `).join('');
  } catch (error) {
    // Keep fallback stores
  }
}

const topupThemeMap = {
  'mobile-legends': { bg: 'linear-gradient(135deg,#1d4ed8,#0ea5e9)', abbr: 'MLBB' },
  'free-fire': { bg: 'linear-gradient(135deg,#ea580c,#f59e0b)', abbr: 'FF' },
  'genshin-impact': { bg: 'linear-gradient(135deg,#4f46e5,#38bdf8)', abbr: 'GI' },
  valorant: { bg: 'linear-gradient(135deg,#e11d48,#fb7185)', abbr: 'VAL' },
  'pubg-mobile': { bg: 'linear-gradient(135deg,#b45309,#facc15)', abbr: 'PUBG' },
  roblox: { bg: 'linear-gradient(135deg,#0f172a,#475569)', abbr: 'RBLX' },
  'honkai-star-rail': { bg: 'linear-gradient(135deg,#312e81,#818cf8)', abbr: 'HSR' },
  'steam-wallet-idr': { bg: 'linear-gradient(135deg,#0b2152,#2563eb)', abbr: 'STM' }
};

async function loadTopupGames() {
  if (!homeTopupGrid) return;
  try {
    const res = await apiFetch('/public/topup/games');
    const items = res.data || [];
    if (!items.length) {
      homeTopupGrid.innerHTML = '<div class="loading-box">Belum ada layanan top up aktif.</div>';
      return;
    }
    homeTopupGrid.innerHTML = items.map((item) => {
      const theme = topupThemeMap[item.slug] || { bg: 'linear-gradient(135deg,#1745a3,#2985f2)', abbr: item.name.slice(0, 3).toUpperCase() };
      const imgSrc = item.image ? item.image.replace(/^\//, '') : '';
      return `
        <a class="topup-home-card" href="pages/public/topup.html?game=${encodeURIComponent(item.slug)}">
          <div class="topup-emblem" style="background:${theme.bg}">
            ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(item.name)}" onerror="this.remove()">` : `<span>${esc(theme.abbr)}</span>`}
            ${item.max_discount > 0 ? `<span class="topup-emblem-disc">-${item.max_discount}%</span>` : ''}
          </div>
          <div class="topup-home-meta">
            <strong>${esc(item.name)}</strong>
            <small>${esc(item.currency_name)} · ${esc(item.publisher || 'Official')}</small>
            <span class="topup-start-price">${item.min_price !== null ? `Mulai ${money(item.min_price)}` : 'Lihat Paket'}</span>
          </div>
        </a>
      `;
    }).join('');
  } catch (error) {
    homeTopupGrid.innerHTML = '<div class="loading-box">Gagal memuat layanan Top Up Game.</div>';
  }
}

startFlashCountdown();
hydrateAuthHeader();
checkApiStatus();
loadTopupGames();
loadCategories();
loadFeaturedGames();
loadStores();
