const checkoutMessage = document.querySelector('#checkout-message');
const checkoutItems = document.querySelector('#checkout-items');
const totalSubtotal = document.querySelector('#checkout-subtotal');
const totalDiscount = document.querySelector('#checkout-discount');
const totalAmount = document.querySelector('#checkout-total');
const createOrderButton = document.querySelector('#create-order-button');

const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');

function setMessage(message, isError = false) {
  checkoutMessage.textContent = message;
  checkoutMessage.className = `notice ${isError ? 'error' : 'success'}`;
}

function renderItems(items) {
  const grouped = {};
  items.forEach((item) => {
    if (!grouped[item.tenant_id]) grouped[item.tenant_id] = { store_name: item.store_name, items: [] };
    grouped[item.tenant_id].items.push(item);
  });

  checkoutItems.innerHTML = Object.values(grouped).map((group) => `
    <div class="tenant-group">
      <div class="tenant-title">${group.store_name}</div>
      ${group.items.map((item) => `
        <div class="summary-item">
          <span>${item.game_name} × ${item.quantity}</span>
          <strong>${money(item.subtotal)}</strong>
        </div>
      `).join('')}
    </div>
  `).join('');
}

async function loadCheckoutPreview() {
  try {
    const result = await apiFetch('/checkout/preview');
    const data = result.data || {};
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    document.querySelector('#customer-name').value = user.name || '';
    document.querySelector('#customer-email').value = user.email || '';
    document.querySelector('#customer-phone').value = user.phone || '';

    if (!data.valid || !data.items || !data.items.length) {
      setMessage('Keranjang masih kosong atau checkout tidak valid.', true);
      createOrderButton.disabled = true;
      totalSubtotal.textContent = money(0);
      totalDiscount.textContent = money(0);
      totalAmount.textContent = money(0);
      checkoutItems.innerHTML = '<p class="muted">Belum ada item untuk checkout.</p>';
      return;
    }

    renderItems(data.items);
    totalSubtotal.textContent = money(data.summary.subtotal);
    totalDiscount.textContent = money(data.summary.discount);
    totalAmount.textContent = money(data.summary.total);

    if (Array.isArray(data.warnings) && data.warnings.length) {
      setMessage(data.warnings.join(' '), true);
    } else {
      setMessage('Preview checkout siap diproses.');
    }

    createOrderButton.disabled = false;
  } catch (error) {
    setMessage(error.message || 'Gagal memuat preview checkout.', true);
    createOrderButton.disabled = true;
  }
}

async function createOrder() {
  createOrderButton.disabled = true;
  setMessage('Memproses pesanan...', false);

  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const phone = document.querySelector('#customer-phone').value.trim();
    if (!phone) {
      setMessage('Nomor telepon wajib diisi.', true);
      document.querySelector('#customer-phone').focus();
      return;
    }
    await apiFetch('/customer/profile', {
      method: 'PUT',
      body: JSON.stringify({ name: user.name || '', phone, profile_image: user.profile_image || null })
    });
    localStorage.setItem('user', JSON.stringify({ ...user, phone }));
    const result = await apiFetch('/checkout', {
      method: 'POST',
      body: JSON.stringify({ note: '' })
    });

    if (result.success) {
      setMessage(`Order berhasil dibuat. Nomor order: ${result.data.order_number}`, false);
      setTimeout(() => {
        window.location.href = 'orders.html';
      }, 1200);
      return;
    }

    setMessage(result.message || 'Checkout gagal.', true);
  } catch (error) {
    setMessage(error.message || 'Checkout gagal.', true);
  } finally {
    createOrderButton.disabled = false;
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
    localStorage.setItem('user', JSON.stringify(me.user));
    await loadCheckoutPreview();
  } catch (error) {
    logout();
  }
}

createOrderButton.addEventListener('click', createOrder);
boot();
