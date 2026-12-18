function showPageMessage(message, isError = false) {
  const element = document.querySelector('#page-message');
  if (!element) return;
  element.textContent = message;
  element.className = `form-message${isError ? ' error' : ' success'}`;
}

function getTenantFormPayload(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function loadTenantIntoForm() {
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) return;
  try {
    const result = await apiFetch(`/tenants/${id}`);
    const tenant = result.data;
    Object.entries(tenant).forEach(([key, value]) => {
      const field = document.querySelector(`[name="${key}"]`);
      if (field) field.value = value || '';
    });
    document.querySelector('#tenant-id').value = id;
  } catch (error) {
    showPageMessage(error.message, true);
  }
}

async function submitTenantForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const id = document.querySelector('#tenant-id')?.value;
  try {
    await apiFetch(id ? `/tenants/${id}` : '/tenants', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(getTenantFormPayload(form))
    });
    window.location.href = 'tenants.html';
  } catch (error) {
    showPageMessage(error.message, true);
  }
}

document.querySelector('#tenant-edit-form')?.addEventListener('submit', submitTenantForm);
loadTenantIntoForm();

function renderStoreLogoMarkup(storeName, logoUrl) {
  const safeName = String(storeName || '').trim();
  const initials = safeName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'G';

  if (logoUrl) {
    return `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(safeName || 'Logo toko')}" />`;
  }

  return `<span class="brand-badge">${escapeHtml(initials)}</span>`;
}

async function loadMyStore() {
  try {
    const result = await apiFetch('/tenants/my-store');
    const tenant = result.data;
    document.querySelectorAll('[data-tenant-field]').forEach(element => {
      element.textContent = tenant[element.dataset.tenantField] || '-';
    });

    const logoNode = document.querySelector('.profile-logo');
    if (logoNode) {
      logoNode.innerHTML = renderStoreLogoMarkup(tenant.store_name, tenant.logo);
    }

    document.querySelectorAll('[name]').forEach(field => {
      if (tenant[field.name] !== undefined) field.value = tenant[field.name] || '';
    });
  } catch (error) {
    showPageMessage(error.message, true);
  }
}

async function updateMyStore(event) {
  event.preventDefault();
  try {
    await apiFetch('/tenants/my-store', {
      method: 'PUT',
      body: JSON.stringify(getTenantFormPayload(event.currentTarget))
    });
    showPageMessage('Informasi toko berhasil diperbarui');
    await loadMyStore();
  } catch (error) {
    showPageMessage(error.message, true);
  }
}

document.querySelector('#my-store-form')?.addEventListener('submit', updateMyStore);
if (document.querySelector('#my-store-form')) loadMyStore();

async function loadPublicStores() {
  const list = document.querySelector('#public-store-list');
  if (!list) return;
  try {
    const result = await apiFetch('/public/tenants');
    list.innerHTML = (result.data || []).map((tenant) => `
      <article class="store-card">
        <div class="store-logo">${renderStoreLogoMarkup(tenant.store_name, tenant.logo)}</div>
        <h3>${escapeHtml(tenant.store_name)}</h3>
        <p>${escapeHtml(tenant.description || 'Toko game digital pilihan.')}</p>
        <a class="button" href="../public/games.html?tenant_id=${encodeURIComponent(tenant.id)}&store=${encodeURIComponent(tenant.store_slug)}">Lihat Toko</a>
      </article>
    `).join('') || '<p class="empty">Belum ada toko aktif.</p>';
  } catch (error) {
    list.innerHTML = `<p class="form-message error">${escapeHtml(error.message)}</p>`;
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[character]));
}

loadPublicStores();
