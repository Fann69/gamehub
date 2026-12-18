const form = document.querySelector('#seller-onboarding-form');
const newAccountFields = document.querySelector('#new-account-fields');
const alreadySellerBox = document.querySelector('#already-seller-box');
const msgEl = document.querySelector('#seller-msg');
const submitBtn = document.querySelector('#seller-submit-btn');

let isLoggedCustomer = false;

function showSellerMsg(text, isError = false) {
  msgEl.textContent = text;
  msgEl.className = `seller-msg ${isError ? 'error' : 'show'}`;
}

function setAccountFieldsRequired(required) {
  ['#seller-name', '#seller-email', '#seller-password'].forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.required = required;
  });
}

async function detectUserState() {
  const token = localStorage.getItem('token');
  if (!token) {
    isLoggedCustomer = false;
    newAccountFields.hidden = false;
    setAccountFieldsRequired(true);
    return;
  }

  try {
    const me = await apiFetch('/auth/me');
    const user = me.user;
    if (user?.role === 'CUSTOMER') {
      isLoggedCustomer = true;
      newAccountFields.hidden = true;
      setAccountFieldsRequired(false);
      document.querySelector('#form-heading').textContent = `Buka Toko untuk ${user.name}`;
      document.querySelector('#form-subheading').textContent = 'Akun pembelimu akan ditingkatkan menjadi Admin Toko dan langsung masuk ke Dashboard Toko.';
      submitBtn.textContent = '🏪 Aktifkan Toko Saya Sekarang';
    } else if (user?.role === 'STORE_ADMIN' || user?.role === 'SUPERADMIN') {
      form.hidden = true;
      alreadySellerBox.hidden = false;
      if (user.role === 'SUPERADMIN') {
        alreadySellerBox.querySelector('strong').textContent = 'Anda login sebagai Superadmin';
        alreadySellerBox.querySelector('a').href = '../superadmin/dashboard.html';
        alreadySellerBox.querySelector('a').textContent = 'Buka Dashboard Superadmin →';
      }
    }
  } catch (error) {
    isLoggedCustomer = false;
    newAccountFields.hidden = false;
    setAccountFieldsRequired(true);
  }
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  submitBtn.disabled = true;
  msgEl.className = 'seller-msg';

  const storePayload = {
    store_name: document.querySelector('#store-name').value.trim(),
    address: document.querySelector('#store-address').value.trim(),
    store_phone: document.querySelector('#store-phone').value.trim(),
    description: document.querySelector('#store-desc').value.trim()
  };

  try {
    let result;
    if (isLoggedCustomer) {
      result = await apiFetch('/customer/open-store', {
        method: 'POST',
        body: JSON.stringify(storePayload)
      });
    } else {
      result = await apiFetch('/auth/register-seller', {
        method: 'POST',
        body: JSON.stringify({
          ...storePayload,
          name: document.querySelector('#seller-name').value.trim(),
          phone: document.querySelector('#seller-phone').value.trim(),
          email: document.querySelector('#seller-email').value.trim(),
          password: document.querySelector('#seller-password').value
        })
      });
    }

    if (result.token && result.user) {
      localStorage.setItem('token', result.token);
      localStorage.setItem('user', JSON.stringify(result.user));
    }
    showSellerMsg(result.message || 'Toko berhasil dibuat!');
    setTimeout(() => {
      window.location.href = '../admin/dashboard.html';
    }, 900);
  } catch (error) {
    showSellerMsg(error.message || 'Gagal membuka toko.', true);
    submitBtn.disabled = false;
  }
});

detectUserState();
