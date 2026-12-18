const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

async function loadGameKeys() {
  try {
    const result = await apiFetch('/my/game-keys');
    const rows = result.data || [];
    const tbody = document.querySelector('#game-keys-body');

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5">Belum ada game key yang dibeli.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((item) => `
      <tr>
        <td>${item.game_name}</td>
        <td>${item.store_name}</td>
        <td>${item.order_number}</td>
        <td><code>${item.license_key}</code></td>
        <td><button class="copy-button" data-key="${item.license_key}">Copy</button></td>
      </tr>
    `).join('');

    document.querySelectorAll('.copy-button').forEach((button) => {
      button.addEventListener('click', async () => {
        const text = button.dataset.key;
        try {
          await navigator.clipboard.writeText(text);
          button.textContent = 'Tersalin';
          setTimeout(() => { button.textContent = 'Copy'; }, 1200);
        } catch (error) {
          button.textContent = 'Gagal';
        }
      });
    });
  } catch (error) {
    document.querySelector('#game-keys-body').innerHTML = `<tr><td colspan="5">${error.message}</td></tr>`;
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
    await loadGameKeys();
  } catch (error) {
    logout();
  }
}

boot();
