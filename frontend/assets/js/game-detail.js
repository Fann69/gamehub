const gameId = Number(new URLSearchParams(window.location.search).get('id'));
const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');
const message = document.querySelector('#message');
const wishlistButton = document.querySelector('#wishlist-toggle');
let isWishlisted = false;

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

function showMessage(text) {
  message.textContent = text;
  message.className = 'message show';
}

function redirectToLogin() {
  localStorage.setItem('login_redirect', window.location.href);
  window.location.href = '../auth/login.html';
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
    apiFetch('/wishlist/count').then((r) => { const el = document.querySelector('#header-wishlist-count'); if (el) el.textContent = r.data?.count ?? 0; }).catch(() => {});
  }
}

function renderWishlistButton() {
  if (wishlistButton) wishlistButton.textContent = isWishlisted ? '♥ Hapus dari Wishlist' : '♡ Tambah ke Wishlist';
}

async function checkWishlist() {
  if (!localStorage.getItem('token')) return;
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'CUSTOMER') return;
    const result = await apiFetch(`/wishlist/check/${gameId}`);
    isWishlisted = result.data.is_wishlisted;
    renderWishlistButton();
  } catch (error) { if (error.status !== 401) showMessage(error.message); }
}

async function toggleWishlist() {
  if (!localStorage.getItem('token')) {
    showMessage('Silakan login untuk menyimpan game ke wishlist.');
    window.setTimeout(() => { window.location.href = '../auth/login.html'; }, 700);
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'CUSTOMER') { showMessage('Wishlist hanya tersedia untuk akun pembeli.'); return; }
    const result = await apiFetch(isWishlisted ? `/wishlist/${gameId}` : '/wishlist', {
      method: isWishlisted ? 'DELETE' : 'POST',
      body: isWishlisted ? undefined : JSON.stringify({ game_id: gameId })
    });
    isWishlisted = result.data.is_wishlisted;
    renderWishlistButton();
    showMessage(isWishlisted ? 'Game disimpan ke wishlist.' : 'Game dihapus dari wishlist.');
    apiFetch('/wishlist/count').then((r) => { const el = document.querySelector('#header-wishlist-count'); if (el) el.textContent = r.data?.count ?? 0; }).catch(() => {});
  } catch (error) { showMessage(error.message); }
}

function renderReviews(rows) {
  const container = document.querySelector('#review-list');
  if (!rows.length) { container.innerHTML = '<p>Belum ada review yang disetujui.</p>'; return; }
  container.innerHTML = rows.map((review) => `<article class="review-card"><h3><span>${escapeHtml(review.reviewer_name)}</span><span class="verified">✓ Verified Purchase</span></h3><div class="review-rating">${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)}</div><p>${escapeHtml(review.comment || 'Tanpa komentar')}</p><span class="review-date">${review.created_at}</span></article>`).join('');
}

async function addCurrentGameToCart(goToCheckout = false) {
  if (!localStorage.getItem('token')) { redirectToLogin(); return; }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user?.role !== 'CUSTOMER') { showMessage('Hanya akun customer yang dapat melakukan pembelian.'); return; }
    await apiFetch('/cart/items', { method: 'POST', body: JSON.stringify({ game_id: gameId, quantity: 1 }) });
    if (goToCheckout) {
      window.location.href = '../customer/checkout.html';
      return;
    }
    showMessage('Game berhasil ditambahkan ke keranjang.');
    apiFetch('/cart/count').then((r) => { const el = document.querySelector('#cart-count'); if (el) el.textContent = r.data?.total_items ?? 0; }).catch(() => {});
  } catch (error) { showMessage(error.message); }
}

async function loadDetail() {
  if (!Number.isInteger(gameId) || gameId < 1) { showMessage('Game tidak valid.'); return; }
  try {
    const [gameResult, ratingResult, reviewsResult] = await Promise.all([
      apiFetch(`/public/games/${gameId}`),
      apiFetch(`/games/${gameId}/rating`),
      apiFetch(`/games/${gameId}/reviews`)
    ]);
    const game = gameResult.data;
    const rating = ratingResult.data;
    const cover = game.image || gameCoverUrls[game.slug] || '';
    const finalPrice = Math.round(Number(game.price) * (1 - Number(game.discount || 0) / 100));

    document.title = `${game.name} | GameHub`;
    document.querySelector('#breadcrumb-game').textContent = game.name;
    document.querySelector('#game-name').textContent = game.name;
    document.querySelector('#game-meta').textContent = `${game.store_name} · ${game.category_name} · ${game.platform || '-'}`;
    document.querySelector('#game-description').textContent = game.description || 'Tidak ada deskripsi.';
    document.querySelector('#game-price').textContent = money(finalPrice);

    const coverEl = document.querySelector('#game-cover');
    if (coverEl) {
      coverEl.innerHTML = cover
        ? `<img src="${escapeHtml(cover)}" alt="Cover ${escapeHtml(game.name)}" onerror="this.remove()">`
        : escapeHtml(game.name.charAt(0));
    }

    const oldPriceEl = document.querySelector('#game-old-price');
    const discountEl = document.querySelector('#game-discount');
    if (Number(game.discount) > 0) {
      oldPriceEl.textContent = money(game.price);
      oldPriceEl.hidden = false;
      discountEl.textContent = `-${Number(game.discount)}%`;
      discountEl.hidden = false;
    }

    document.querySelector('#store-banner-name').textContent = `✓ ${game.store_name}`;
    document.querySelector('#store-banner-link').href = `games.html?tenant_id=${game.tenant_id}`;
    document.querySelector('#spec-developer').textContent = game.developer || '-';
    document.querySelector('#spec-publisher').textContent = game.publisher || '-';
    document.querySelector('#spec-platform').textContent = game.platform || '-';
    document.querySelector('#spec-stock').textContent = Number(game.stock) > 0 ? `${game.stock} key tersedia` : 'Stok habis';

    document.querySelector('#game-rating').textContent = rating.total_reviews ? `★★★★★ ${rating.average_rating} · ${rating.total_reviews} review` : 'Belum ada rating';
    document.querySelector('#rating-breakdown').textContent = Object.entries(rating.rating_distribution).reverse().map(([key, value]) => `${key}★ ${value}`).join(' · ');
    renderReviews(reviewsResult.data || []);

    document.querySelector('#add-cart').onclick = () => addCurrentGameToCart(false);
    document.querySelector('#buy-now')?.addEventListener('click', () => addCurrentGameToCart(true));
    wishlistButton?.addEventListener('click', toggleWishlist);
    await checkWishlist();
    await prepareReviewForm();
  } catch (error) { showMessage(error.message || 'Gagal memuat detail game.'); }
}

async function prepareReviewForm() {
  if (!localStorage.getItem('token')) return;
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'CUSTOMER') return;
    const result = await apiFetch('/reviews/my');
    const existing = (result.data || []).find((review) => review.game_id === gameId);
    const form = document.querySelector('#review-form');
    form.hidden = false;
    form.querySelector('h3').textContent = existing ? 'Edit Review' : 'Tulis Review';
    form.rating.value = existing?.rating || '';
    form.comment.value = existing?.comment || '';
    form.onsubmit = async (event) => {
      event.preventDefault();
      const payload = { rating: Number(form.rating.value), comment: form.comment.value };
      try {
        const endpoint = existing ? `/reviews/${existing.id}` : '/reviews';
        await apiFetch(endpoint, { method: existing ? 'PUT' : 'POST', body: JSON.stringify(existing ? payload : { game_id: gameId, ...payload }) });
        showMessage('Review berhasil dikirim dan menunggu moderasi.');
        form.reset();
      } catch (error) { showMessage(error.message); }
    };
  } catch (error) {
    if (error.status === 401) return;
  }
}

hydrateHeader();
loadDetail();
