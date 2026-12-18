async function loadLibrary() {
  const container = document.querySelector('#library-list');

  try {
    const result = await apiFetch('/customer/library');
    const rows = result.data || [];

    if (!rows.length) {
      container.innerHTML = '<div class="empty">Belum ada game yang dibeli.</div>';
      return;
    }

    container.innerHTML = rows.map((game) => `
      <article class="game-item">
        <h3>${game.game_name}</h3>
        <p>${game.store_name}</p>
        <p>Order: ${game.order_number || '-'}</p>
        <a class="small-link" href="game-keys.html">Lihat key</a>
        <a class="small-link" href="../public/game-detail.html?id=${game.game_id}#review-form">${game.review_id ? 'Edit Review' : 'Tulis Review'}</a>
      </article>
    `).join('');
  } catch (error) {
    container.innerHTML = `<div class="empty">${error.message}</div>`;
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

    await loadLibrary();
  } catch (error) {
    console.error(error);
    logout();
  }
}

boot();
