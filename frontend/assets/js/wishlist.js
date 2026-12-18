const grid = document.querySelector('#wishlist-grid');
const loading = document.querySelector('#wishlist-loading');
const empty = document.querySelector('#wishlist-empty');
const message = document.querySelector('#wishlist-message');
let page = 1;
let totalPages = 1;
let searchTimer;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');
function showMessage(text) { message.textContent = text; }
function finalPrice(game) { return Math.round(Number(game.price) * (1 - Number(game.discount || 0) / 100)); }
function statusFor(game) { if (game.owned) return ['owned', 'Sudah dimiliki']; if (game.game_status !== 'ACTIVE' || game.tenant_status !== 'ACTIVE') return ['unavailable', 'Sementara tidak tersedia']; return ['available', 'Tersedia']; }

function renderWishlist(rows) {
  grid.innerHTML = rows.map((game) => {
    const [statusClass, statusText] = statusFor(game);
    const image = game.image ? `<img src="${escapeHtml(game.image)}" alt="${escapeHtml(game.game_name)}">` : escapeHtml(game.game_name.charAt(0));
    const action = game.owned ? '<a class="button" href="game-library.html">Lihat Game Saya</a>' : `<button class="button" data-cart="${game.game_id}" ${statusClass === 'unavailable' ? 'disabled' : ''}>Tambah ke Keranjang</button>`;
    return `<article class="wishlist-card"><div class="game-image">${image}</div><div class="wishlist-card-body"><h2>${escapeHtml(game.game_name)}</h2><p class="store">${escapeHtml(game.store_name)}</p><p class="category">${escapeHtml(game.category_name)}</p><p class="rating">${game.total_reviews ? `★★★★★ ${game.average_rating} · ${game.total_reviews} review` : 'Belum ada rating'}</p><p class="price">${money(finalPrice(game))}</p><span class="status ${statusClass}">${statusText}</span><div class="card-actions"><a class="button secondary" href="../public/game-detail.html?id=${game.game_id}">Lihat detail</a>${action}<button class="button remove" data-remove="${game.game_id}">Hapus</button></div></div></article>`;
  }).join('');
}

async function updateWishlistBadge() {
  try { const result = await apiFetch('/wishlist/count'); document.querySelector('#wishlist-count').textContent = result.data.count; } catch (error) { document.querySelector('#wishlist-count').textContent = '0'; }
}
async function updateCartBadge() {
  try { const result = await apiFetch('/cart/count'); document.querySelector('#cart-count').textContent = result.data.total_items; } catch (error) { document.querySelector('#cart-count').textContent = '0'; }
}
async function loadWishlist() {
  loading.hidden = false; grid.hidden = true; empty.hidden = true;
  const params = new URLSearchParams({ page, limit: 12, search: document.querySelector('#wishlist-search').value, sort: document.querySelector('#wishlist-sort').value, filter: document.querySelector('#wishlist-filter').value });
  try {
    const result = await apiFetch(`/wishlist?${params}`);
    const rows = result.data || [];
    totalPages = Math.max(1, result.pagination?.totalPages || 1);
    document.querySelector('#page-label').textContent = `Halaman ${page} dari ${totalPages}`;
    document.querySelector('#previous-page').disabled = page <= 1;
    document.querySelector('#next-page').disabled = page >= totalPages;
    loading.hidden = true;
    if (!rows.length) { empty.hidden = false; return; }
    renderWishlist(rows); grid.hidden = false;
  } catch (error) { loading.hidden = true; showMessage(error.message || 'Gagal memuat wishlist.'); }
}
async function addWishlistGameToCart(gameId) {
  try { await apiFetch('/cart/items', { method: 'POST', body: JSON.stringify({ game_id: gameId, quantity: 1 }) }); showMessage('Game ditambahkan ke keranjang.'); await updateCartBadge(); } catch (error) { showMessage(error.message); }
}
async function removeFromWishlist(gameId) {
  try { await apiFetch(`/wishlist/${gameId}`, { method: 'DELETE' }); showMessage('Game dihapus dari wishlist.'); await updateWishlistBadge(); await loadWishlist(); } catch (error) { showMessage(error.message); }
}

grid.addEventListener('click', (event) => { const cart = event.target.closest('[data-cart]'); const remove = event.target.closest('[data-remove]'); if (cart) addWishlistGameToCart(Number(cart.dataset.cart)); if (remove) removeFromWishlist(Number(remove.dataset.remove)); });
document.querySelector('#wishlist-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 1; loadWishlist(); }, 250); });
document.querySelector('#wishlist-sort').addEventListener('change', () => { page = 1; loadWishlist(); });
document.querySelector('#wishlist-filter').addEventListener('change', () => { page = 1; loadWishlist(); });
document.querySelector('#previous-page').addEventListener('click', () => { if (page > 1) { page -= 1; loadWishlist(); } });
document.querySelector('#next-page').addEventListener('click', () => { if (page < totalPages) { page += 1; loadWishlist(); } });

async function boot() {
  if (!localStorage.getItem('token')) { window.location.href = '../auth/login.html'; return; }
  try { const me = await apiFetch('/auth/me'); if (me.user.role !== 'CUSTOMER') return redirectByRole(me.user.role); await updateWishlistBadge(); await updateCartBadge(); await loadWishlist(); } catch (error) { logout(); }
}
boot();
