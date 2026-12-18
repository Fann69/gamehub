const tenantList = document.querySelector('#tenant-list');
const tenantDialog = document.querySelector('#tenant-dialog');
const tenantForm = document.querySelector('#tenant-form');
const pageMessage = document.querySelector('#page-message');
const dialogMessage = document.querySelector('#dialog-message');
let tenants = [];

function setMessage(element, message, isError = false) {
  element.textContent = message;
  element.className = `form-message${isError ? ' error' : ' success'}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[character]));
}

function renderStats() {
  document.querySelector('#total-tenants').textContent = tenants.length;
  document.querySelector('#active-tenants').textContent = tenants.filter(tenant => tenant.status === 'ACTIVE').length;
  document.querySelector('#inactive-tenants').textContent = tenants.filter(tenant => tenant.status !== 'ACTIVE').length;
}

function renderTenants() {
  renderStats();
  if (!tenants.length) {
    tenantList.innerHTML = '<tr><td colspan="5" class="empty">Belum ada toko.</td></tr>';
    return;
  }

  tenantList.innerHTML = tenants.map(tenant => `<tr>
    <td><strong>${escapeHtml(tenant.store_name)}</strong><small>${escapeHtml(tenant.description || 'Tanpa deskripsi')}</small></td>
    <td><code>${escapeHtml(tenant.store_slug)}</code></td>
    <td><span class="status status-${tenant.status.toLowerCase()}">${escapeHtml(tenant.status)}</span></td>
    <td>${escapeHtml(tenant.email || tenant.phone || '-')}</td>
    <td class="actions"><button class="table-action" data-action="edit" data-id="${tenant.id}">Edit</button><button class="table-action" data-action="status" data-id="${tenant.id}">${tenant.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}</button><button class="table-action danger" data-action="delete" data-id="${tenant.id}">Hapus</button></td>
  </tr>`).join('');
}

async function loadTenants() {
  tenantList.innerHTML = '<tr><td colspan="5" class="empty">Memuat data toko...</td></tr>';
  try {
    const result = await apiFetch('/tenants');
    tenants = result.data || [];
    renderTenants();
  } catch (error) {
    setMessage(pageMessage, error.message, true);
    tenantList.innerHTML = '<tr><td colspan="5" class="empty">Data toko gagal dimuat.</td></tr>';
  }
}

function openTenantForm(tenant = null) {
  tenantForm.reset();
  document.querySelector('#tenant-id').value = tenant?.id || '';
  document.querySelector('#dialog-title').textContent = tenant ? 'Edit toko' : 'Tambah toko';
  document.querySelector('#store-name').value = tenant?.store_name || '';
  document.querySelector('#store-slug').value = tenant?.store_slug || '';
  document.querySelector('#store-email').value = tenant?.email || '';
  document.querySelector('#store-phone').value = tenant?.phone || '';
  document.querySelector('#store-address').value = tenant?.address || '';
  document.querySelector('#store-description').value = tenant?.description || '';
  document.querySelector('#store-slug').disabled = Boolean(tenant);
  dialogMessage.textContent = '';
  tenantDialog.showModal();
}

async function saveTenant(event) {
  event.preventDefault();
  const id = document.querySelector('#tenant-id').value;
  const payload = {
    store_name: document.querySelector('#store-name').value,
    store_slug: document.querySelector('#store-slug').value,
    email: document.querySelector('#store-email').value,
    phone: document.querySelector('#store-phone').value,
    address: document.querySelector('#store-address').value,
    description: document.querySelector('#store-description').value
  };

  try {
    await apiFetch(id ? `/tenants/${id}` : '/tenants', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    tenantDialog.close();
    setMessage(pageMessage, id ? 'Toko berhasil diperbarui' : 'Toko berhasil dibuat');
    await loadTenants();
  } catch (error) {
    setMessage(dialogMessage, error.message, true);
  }
}

async function updateStatus(tenant) {
  const nextStatus = tenant.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
  try {
    await apiFetch(`/tenants/${tenant.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
    setMessage(pageMessage, `Status ${tenant.store_name} menjadi ${nextStatus}`);
    await loadTenants();
  } catch (error) {
    setMessage(pageMessage, error.message, true);
  }
}

async function deleteTenant(tenant) {
  if (!window.confirm(`Hapus toko ${tenant.store_name}?`)) return;
  try {
    await apiFetch(`/tenants/${tenant.id}`, { method: 'DELETE' });
    setMessage(pageMessage, 'Toko berhasil dihapus');
    await loadTenants();
  } catch (error) {
    setMessage(pageMessage, error.message, true);
  }
}

document.querySelector('#user-name').textContent = JSON.parse(localStorage.getItem('user') || '{}').name || '';
document.querySelector('#open-create').addEventListener('click', () => openTenantForm());
document.querySelector('#refresh-tenants').addEventListener('click', loadTenants);
tenantForm.addEventListener('submit', saveTenant);
tenantList.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const tenant = tenants.find(item => item.id === Number(button.dataset.id));
  if (button.dataset.action === 'edit') openTenantForm(tenant);
  if (button.dataset.action === 'status') updateStatus(tenant);
  if (button.dataset.action === 'delete') deleteTenant(tenant);
});
loadTenants();
