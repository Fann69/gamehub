const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/\s/g, ' ');
const paymentChannels = {
  BANK_TRANSFER: ['BCA', 'BRI', 'BNI', 'Mandiri'],
  E_WALLET: ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja'],
  QRIS: ['QRIS']
};
const paymentInstructions = {
  BCA: 'Transfer ke rekening BCA toko sesuai nominal total, lalu simpan bukti transfer.',
  BRI: 'Transfer ke rekening BRI toko sesuai nominal total, lalu simpan bukti transfer.',
  BNI: 'Transfer ke rekening BNI toko sesuai nominal total, lalu simpan bukti transfer.',
  Mandiri: 'Transfer ke rekening Mandiri toko sesuai nominal total, lalu simpan bukti transfer.',
  GoPay: 'Kirim pembayaran melalui GoPay sesuai nominal total dan simpan bukti transaksi.',
  OVO: 'Kirim pembayaran melalui OVO sesuai nominal total dan simpan bukti transaksi.',
  DANA: 'Kirim pembayaran melalui DANA sesuai nominal total dan simpan bukti transaksi.',
  ShopeePay: 'Kirim pembayaran melalui ShopeePay sesuai nominal total dan simpan bukti transaksi.',
  LinkAja: 'Kirim pembayaran melalui LinkAja sesuai nominal total dan simpan bukti transaksi.',
  QRIS: 'Scan QRIS toko, bayar sesuai nominal total, lalu simpan bukti transaksi.'
};

let linkedEwallets = [];

function parseOrderId() {
  const params = new URLSearchParams(window.location.search);
  return Number(params.get('id')) || null;
}

function renderPaymentForm(order, payment) {
  const panel = document.querySelector('#payment-panel');
  const selectedMethod = payment?.payment_method || 'QRIS';
  const amount = Number(order.total_amount || 0);
  const accounts = order.payment_accounts || [];
  const account = accounts[0] || {};

  panel.innerHTML = `
    <div class="payment-box">
      <div class="header-row">
        <div>
          <p class="eyebrow">PEMBAYARAN</p>
          <h2>Checkout pembayaran</h2>
        </div>
      </div>

      <div class="order-summary">
        <div><span>Order</span><strong>${order.order_number}</strong></div>
        <div><span>Total</span><strong>${money(amount)}</strong></div>
      </div>

      <div class="notice">
        Ikuti langkah pembayaran berikut dan simpan bukti transaksi Anda.
      </div>

      <div class="method-list">
        ${Object.entries(paymentChannels).map(([method, channels]) => `
          <label class="method-option ${selectedMethod === method ? 'selected' : ''}">
            <input type="radio" name="payment_method" value="${method}" ${selectedMethod === method ? 'checked' : ''}>
            <span>${method === 'BANK_TRANSFER' ? 'Bank Transfer' : method === 'E_WALLET' ? 'E-Wallet' : 'QRIS'}<small>${channels.join(', ')}</small></span>
          </label>
        `).join('')}
      </div>
      <div id="payment-destination" class="payment-destination"></div>
      <label class="channel-label" for="payment-channel">Pilih tujuan pembayaran</label>
      <select id="payment-channel" class="payment-channel"></select>

      <button id="create-payment-button" class="primary-button" type="button">Buat Pembayaran</button>
    </div>
  `;

  const methodInputs = document.querySelectorAll('input[name="payment_method"]');
  const channelSelect = document.querySelector('#payment-channel');
  const renderDestination = () => {
    const method = document.querySelector('input[name="payment_method"]:checked')?.value || 'QRIS';
    const channel = channelSelect.value;
    const destination = document.querySelector('#payment-destination');
    if (method === 'BANK_TRANSFER') {
      destination.innerHTML = `<strong>${account.store_name || 'Toko'}</strong><br>${account.bank_name || 'Rekening bank belum diatur'}: ${account.bank_account || '-'}<br>a.n. ${account.bank_account_name || '-'}`;
    } else if (method === 'E_WALLET') {
      const matchedWallet = linkedEwallets.find((w) => String(w.provider).toUpperCase() === String(channel).toUpperCase());
      const walletBadge = matchedWallet
        ? `<div style="margin-top:8px;padding:7px 10px;border-radius:7px;background:#dcfce7;color:#166534;font-size:12.5px;font-weight:700">✓ Akun ${channel} Anda terhubung (${matchedWallet.account_number_masked})</div>`
        : `<div style="margin-top:8px;font-size:12px;color:#475569">Ingin pakai pembayaran cepat? <a href="profile.html?connect=${encodeURIComponent(channel.toUpperCase())}#ewallet-section" style="color:#1d4ed8;font-weight:700">Hubungkan akun ${channel} Anda →</a></div>`;
      destination.innerHTML = `<strong>${account.store_name || 'Toko'}</strong><br>${account.ewallet_name || 'E-wallet belum diatur'}: ${account.ewallet_account || '-'}${walletBadge}`;
    } else {
      destination.innerHTML = account.qris_image ? `<strong>QRIS ${account.store_name || 'Toko'}</strong><img src="${account.qris_image}" alt="QRIS toko">` : '<strong>QRIS</strong><br>QRIS toko belum diatur.';
    }
  };
  const updateChannels = () => {
    const method = document.querySelector('input[name="payment_method"]:checked')?.value || 'QRIS';
    channelSelect.innerHTML = paymentChannels[method].map((channel) => `<option value="${channel}">${channel}</option>`).join('');
    methodInputs.forEach((input) => input.closest('.method-option').classList.toggle('selected', input.checked));
    renderDestination();
  };
  channelSelect.addEventListener('change', renderDestination);
  methodInputs.forEach((input) => input.addEventListener('change', updateChannels));
  updateChannels();

  document.querySelector('#create-payment-button').addEventListener('click', async () => {
    const method = document.querySelector('input[name="payment_method"]:checked')?.value || 'QRIS';
    const channel = channelSelect.value;
    try {
      const result = await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({ order_id: order.id, payment_method: method, payment_channel: channel })
      });
      showPaymentStatus(order.id, result.data);
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

function showToast(message, isError = false) {
  const element = document.querySelector('#payment-message');
  if (!element) return;
  element.textContent = message;
  element.className = `notice ${isError ? 'error' : 'success'}`;
}

async function showPaymentStatus(orderId, payment = null) {
  const panel = document.querySelector('#payment-panel');
  const paymentResult = await apiFetch(`/payments/order/${orderId}`);
  const paymentData = paymentResult.data || {};
  const order = {
    id: paymentData.order_id || orderId,
    order_number: paymentData.order_number,
    total_amount: Number(paymentData.amount || 0),
    payment_status: paymentData.payment_status,
    status: paymentData.order_status,
    payment_accounts: paymentData.payment_accounts || []
  };
  const currentPayment = paymentData.payment;

  if (!currentPayment) {
    renderPaymentForm(order, null);
    return;
  }

  const statusLabel = currentPayment.status;
  const hasCustomerConfirmation = Boolean(currentPayment.customer_confirmed_at);
  panel.innerHTML = `
    <div class="payment-box">
      <div class="header-row">
        <div>
          <p class="eyebrow">STATUS PEMBAYARAN</p>
          <h2>Menunggu Pembayaran</h2>
        </div>
      </div>

      <div class="order-summary">
        <div><span>Order</span><strong>${order.order_number}</strong></div>
        <div><span>Total</span><strong>${money(order.total_amount)}</strong></div>
      </div>

      <div class="detail-grid">
        <div><span>Metode</span><strong>${currentPayment.payment_method} · ${currentPayment.payment_channel || '-'}</strong></div>
        <div><span>Transaction ID</span><strong>${currentPayment.transaction_id}</strong></div>
        <div><span>Status</span><strong>${statusLabel}</strong></div>
        <div><span>Created At</span><strong>${currentPayment.created_at || '-'}</strong></div>
      </div>

      ${statusLabel === 'PENDING' ? `<div class="notice"><strong>Langkah selanjutnya</strong><br>1. ${paymentInstructions[currentPayment.payment_channel] || 'Selesaikan pembayaran sesuai metode yang dipilih.'}<br>2. Pastikan nominal pembayaran tepat: <strong>${money(order.total_amount)}</strong>.<br>3. ${hasCustomerConfirmation ? 'Konfirmasi Anda sudah diterima. Admin toko sedang memeriksa pembayaran.' : 'Setelah membayar, tekan tombol di bawah. Admin toko akan memeriksa sebelum menyetujui.'}</div>
        ${!hasCustomerConfirmation ? '<button id="confirm-submitted" class="primary-button" type="button">Saya Sudah Melakukan Pembayaran</button>' : ''}` : ''}
    </div>
  `;
  document.querySelector('#confirm-submitted')?.addEventListener('click', async () => {
    const button = document.querySelector('#confirm-submitted');
    button.disabled = true;
    try {
      await apiFetch(`/payments/${currentPayment.id}/confirm-submitted`, { method: 'POST' });
      await showPaymentStatus(orderId);
    } catch (error) { button.disabled = false; showToast(error.message, true); }
  });
}

async function loadPaymentPage() {
  const orderId = parseOrderId();
  if (!orderId) {
    document.querySelector('#payment-panel').innerHTML = '<p>Order tidak valid.</p>';
    return;
  }

  try {
    const result = await apiFetch(`/payments/order/${orderId}`);
    const orderData = result.data || {};
    const order = {
      id: orderId,
      order_number: orderData.order_number,
      total_amount: Number(orderData.amount || 0),
      status: orderData.order_status,
      payment_status: orderData.payment_status,
      payment_accounts: orderData.payment_accounts || []
    };
    if (orderData.payment) {
      await showPaymentStatus(orderId, orderData.payment);
    } else {
      renderPaymentForm(order, null);
    }
  } catch (error) {
    document.querySelector('#payment-panel').innerHTML = `<p>${error.message}</p>`;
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
    try {
      const wRes = await apiFetch('/customer/ewallets');
      linkedEwallets = wRes.data || [];
    } catch (e) { linkedEwallets = []; }
    await loadPaymentPage();
  } catch (error) {
    logout();
  }
}

boot();
