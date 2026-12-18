function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.className = `form-message${isError ? ' error' : ' success'}`;
}

function redirectByRole(role) {
  const destinations = {
    SUPERADMIN: '../superadmin/dashboard.html',
    STORE_ADMIN: '../admin/dashboard.html',
    CUSTOMER: '../customer/dashboard.html'
  };

  window.location.href = destinations[role] || '../auth/login.html';
}

async function handleRegister(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = form.querySelector('.form-message');
  const password = form.password.value;

  if (password !== form.password_confirmation.value) {
    showMessage(message, 'Konfirmasi password tidak cocok', true);
    return;
  }

  try {
    const result = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name.value,
        email: form.email.value,
        phone: form.phone.value,
        password
      })
    });
    showMessage(message, `${result.message}. Mengarahkan ke halaman login...`);
    form.reset();
    setTimeout(() => { window.location.href = 'login.html'; }, 900);
  } catch (error) {
    showMessage(message, error.message, true);
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = form.querySelector('.form-message');

  try {
    const result = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: form.email.value, password: form.password.value })
    });
    localStorage.setItem('token', result.token);
    localStorage.setItem('user', JSON.stringify(result.user));
    if (result.user.role === 'CUSTOMER') {
      const loginRedirect = localStorage.getItem('login_redirect');
      localStorage.removeItem('login_redirect');
      if (loginRedirect) { window.location.href = loginRedirect; return; }
    }
    redirectByRole(result.user.role);
  } catch (error) {
    showMessage(message, error.message, true);
  }
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '../auth/login.html';
}

document.querySelector('#register-form')?.addEventListener('submit', handleRegister);
document.querySelector('#login-form')?.addEventListener('submit', handleLogin);
window.logout = logout;