const cartLoading = document.querySelector('#cart-loading');
const cartContent = document.querySelector('#cart-content');
const emptyCart = document.querySelector('#empty-cart');
const cartItems = document.querySelector('#cart-items');
const cartMessage = document.querySelector('#cart-message');
let cartData = null;

const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0).replace(/\s/g, ' ');
const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
const showCartMessage = (text, isError = false) => { cartMessage.textContent = text; cartMessage.className = `cart-message${isError ? ' error' : ''}`; };

function itemWarnings(item) {
  let html = '';
  if (item.unavailable) html += '<div class="warning">Game ini tidak tersedia untuk dibeli saat ini.</div>';
  if (item.stock_insufficient && !item.unavailable) html += `<div class="warning">Stock hanya tersisa ${item.stock_available}. Silakan kurangi jumlah.</div>`;
  if (item.price_changed) html += `<div class="warning">Harga berubah dari ${money(item.previous_cart_price)} menjadi ${money(item.unit_price)}.</div>`;
  return html;
}

function render() {
  const groups = {};
  (cartData.items || []).forEach((item) => (groups[item.tenant_id] ??= { name: item.store_name, items: [] }).items.push(item));
  cartItems.innerHTML = Object.values(groups).map((group) => `<section class="store-group"><h2 class="store-title">${esc(group.name)}</h2>${group.items.map((item) => `<article class="cart-item"><div class="item-image">${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.game_name)}" style="width:100%;height:100%;object-fit:cover">` : esc(item.game_name.charAt(0))}</div><div class="item-info"><strong>${esc(item.game_name)}</strong><small>${money(item.final_unit_price)} per item · Stock ${item.stock_available}</small><div class="item-price">${item.discount ? `<del>${money(item.unit_price)}</del>` : ''}${money(item.subtotal)}</div>${itemWarnings(item)}</div><div class="item-actions"><div class="quantity"><button data-a="minus" data-id="${item.id}" ${item.unavailable ? 'disabled' : ''}>-</button><span>${item.quantity}</span><button data-a="plus" data-id="${item.id}" ${item.unavailable ? 'disabled' : ''}>+</button></div><button class="remove-item" data-a="remove" data-id="${item.id}">Hapus</button></div></article>`).join('')}</section>`).join('');
  document.querySelector('#total-items').textContent = cartData.summary.total_items;
  document.querySelector('#subtotal').textContent = money(cartData.summary.subtotal + cartData.summary.discount);
  document.querySelector('#discount').textContent = money(cartData.summary.discount);
  document.querySelector('#total').textContent = money(cartData.summary.total);
  document.querySelector('#checkout-button').disabled = cartData.items.some((item) => item.unavailable || item.stock_insufficient);
}

async function loadCart() {
  cartLoading.classList.remove('hidden'); cartContent.classList.add('hidden'); emptyCart.classList.add('hidden');
  try {
    const result = await apiFetch('/cart'); cartData = result.data; cartLoading.classList.add('hidden');
    if (!cartData.items.length) { emptyCart.classList.remove('hidden'); return; }
    cartContent.classList.remove('hidden'); render(); await updateCartBadge();
  } catch (error) { cartLoading.textContent = 'Gagal memuat keranjang.'; showCartMessage(error.message, true); }
}

async function updateItem(id, quantity) {
  try { await apiFetch(`/cart/items/${id}`, { method: 'PUT', body: JSON.stringify({ quantity }) }); await loadCart(); }
  catch (error) { showCartMessage(error.message, true); }
}

cartItems.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-a]'); if (!button) return;
  const item = cartData.items.find((entry) => entry.id === Number(button.dataset.id)); if (!item) return;
  if (button.dataset.a === 'remove') {
    try { await apiFetch(`/cart/items/${item.id}`, { method: 'DELETE' }); await loadCart(); }
    catch (error) { showCartMessage(error.message, true); }
  } else await updateItem(item.id, item.quantity + (button.dataset.a === 'plus' ? 1 : -1));
});

document.querySelector('#clear-cart').addEventListener('click', async () => {
  if (!confirm('Kosongkan semua isi keranjang?')) return;
  try { await apiFetch('/cart', { method: 'DELETE' }); await loadCart(); }
  catch (error) { showCartMessage(error.message, true); }
});

document.querySelector('#checkout-button').addEventListener('click', async () => {
  try {
    const preview = await apiFetch('/checkout/preview');
    if (!preview.data?.items?.length) { showCartMessage('Keranjang masih kosong. Silakan tambahkan game terlebih dahulu.', true); return; }
    window.location.href = '../customer/checkout.html';
  } catch (error) { showCartMessage(error.message, true); }
});

async function updateCartBadge() {
  const badge = document.querySelector('#cart-count'); if (!badge) return;
  try { badge.textContent = (await apiFetch('/cart/count')).data.total_items; } catch (error) { badge.textContent = '0'; }
}

async function boot() {
  if (!localStorage.getItem('token')) return window.location.href = '../auth/login.html';
  try { const me = await apiFetch('/auth/me'); if (me.user.role !== 'CUSTOMER') return redirectByRole(me.user.role); await loadCart(); }
  catch (error) { logout(); }
}

boot();