const userList = document.querySelector('#user-list');
const userDialog = document.querySelector('#user-dialog');
const userForm = document.querySelector('#user-form');
const detailDialog = document.querySelector('#detail-dialog');
const passwordDialog = document.querySelector('#password-dialog');
const pageMessage = document.querySelector('#page-message');
const modalMessage = document.querySelector('#modal-message');
let users = [];
let currentPage = 1;
let totalPages = 1;
let currentUser = null;
let searchTimer;

function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character])); }
function message(element, text, error = false) { element.textContent = text; element.className = `form-message${error ? ' error' : ' success'}`; }
function statusBadge(value) { return `<span class="badge badge-${String(value).toLowerCase()}">${escapeHtml(value)}</span>`; }
function roleLabel(value) { return ({ SUPERADMIN: 'Admin Utama', STORE_ADMIN: 'Admin Toko', CUSTOMER: 'Pembeli' }[value] || value); }
function roleBadge(value) { return `<span class="role-badge role-${String(value).toLowerCase()}">${escapeHtml(roleLabel(value))}</span>`; }
function formatDate(value) { if (!value) return '-'; return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(String(value).replace(' ', 'T'))); }

function renderUsers() {
  document.querySelector('#result-count').textContent = `${users.length} pengguna pada halaman ini`;
  document.querySelector('#page-label').textContent = `Halaman ${currentPage} dari ${totalPages}`;
  document.querySelector('#previous-page').disabled = currentPage <= 1;
  document.querySelector('#next-page').disabled = currentPage >= totalPages;
  if (!users.length) { userList.innerHTML = '<tr><td colspan="6" class="empty-state">Pengguna tidak ditemukan.</td></tr>'; return; }
  userList.innerHTML = users.map(user => `<tr><td><div class="user-cell"><span class="user-avatar">${escapeHtml((user.name || '?').charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(user.name)}</strong><small>${escapeHtml(user.email)}${user.phone ? ` · ${escapeHtml(user.phone)}` : ''}</small></div></div></td><td>${roleBadge(user.role)}</td><td>${statusBadge(user.status)}</td><td>${user.tenant ? `<strong>${escapeHtml(user.tenant.store_name)}</strong><small>${statusBadge(user.tenant.status)}</small>` : '<span class="muted">Tidak ada toko</span>'}</td><td>${formatDate(user.created_at)}</td><td><div class="row-actions"><button class="table-action" data-action="detail" data-id="${user.id}">Detail</button><button class="table-action" data-action="edit" data-id="${user.id}">Edit</button><button class="table-action" data-action="password" data-id="${user.id}">Password</button><button class="table-action ${user.status === 'ACTIVE' ? 'danger' : ''}" data-action="status" data-id="${user.id}">${user.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}</button></div></td></tr>`).join('');
}

async function loadUsers(resetPage = false) {
  if (resetPage) currentPage = 1;
  userList.innerHTML = '<tr><td colspan="6" class="loading">Memuat data...</td></tr>';
  const params = new URLSearchParams({ page: currentPage, limit: 10, search: document.querySelector('#search').value.trim(), role: document.querySelector('#role-filter').value, status: document.querySelector('#status-filter').value });
  try {
    const result = await apiFetch(`/users?${params}`);
    users = result.data || [];
    totalPages = Math.max(1, result.pagination?.totalPages || 1);
    renderUsers();
  } catch (error) {
    message(pageMessage, error.message || 'Gagal memuat pengguna.', true);
    userList.innerHTML = '<tr><td colspan="6" class="empty-state">Data gagal dimuat.</td></tr>';
  }
}

async function loadTenants() {
  const result = await apiFetch('/tenants');
  const select = document.querySelector('#user-tenant-input');
  select.innerHTML = '<option value="">Pilih toko</option>' + (result.data || []).map(tenant => `<option value="${tenant.id}" ${tenant.status !== 'ACTIVE' ? 'disabled' : ''}>${escapeHtml(tenant.store_name)}${tenant.status !== 'ACTIVE' ? ' (tidak aktif)' : ''}</option>`).join('');
}

function toggleTenantField() {
  const isAdmin = document.querySelector('#user-role-input').value === 'STORE_ADMIN';
  document.querySelector('#tenant-field').hidden = !isAdmin;
  document.querySelector('#user-tenant-input').required = isAdmin;
}

function clearForm() { userForm.reset(); document.querySelector('#user-id').value = ''; document.querySelector('#modal-title').textContent = 'Tambah Pengguna'; document.querySelector('#modal-eyebrow').textContent = 'NEW ACCOUNT'; document.querySelector('#password-field').hidden = false; document.querySelector('#user-password-input').required = true; document.querySelector('#user-role-input').value = 'CUSTOMER'; document.querySelector('#user-tenant-input').value = ''; modalMessage.textContent = ''; toggleTenantField(); }

function openCreate() { clearForm(); userDialog.showModal(); }
function openEdit(user) { currentUser = user; clearForm(); document.querySelector('#user-id').value = user.id; document.querySelector('#modal-title').textContent = 'Edit Pengguna'; document.querySelector('#modal-eyebrow').textContent = 'EDIT ACCOUNT'; document.querySelector('#password-field').hidden = true; document.querySelector('#user-password-input').required = false; document.querySelector('#user-name-input').value = user.name; document.querySelector('#user-email-input').value = user.email; document.querySelector('#user-phone-input').value = user.phone || ''; document.querySelector('#user-role-input').value = user.role; document.querySelector('#user-tenant-input').value = user.tenant?.id || ''; toggleTenantField(); userDialog.showModal(); }

async function saveUser(event) {
  event.preventDefault();
  const id = document.querySelector('#user-id').value;
  const role = document.querySelector('#user-role-input').value;
  const payload = { name: document.querySelector('#user-name-input').value, email: document.querySelector('#user-email-input').value, phone: document.querySelector('#user-phone-input').value, role };
  if (role === 'STORE_ADMIN') payload.tenant_id = Number(document.querySelector('#user-tenant-input').value);
  if (!id) payload.password = document.querySelector('#user-password-input').value;
  try { await apiFetch(id ? `/users/${id}` : '/users', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); userDialog.close(); message(pageMessage, id ? 'Data pengguna berhasil diperbarui.' : 'Pengguna berhasil dibuat.'); await loadUsers(); } catch (error) { message(modalMessage, error.message, true); }
}

function openDetail(user) { detailDialog.querySelector('#detail-content').innerHTML = `<div class="detail-grid"><span>Nama</span><strong>${escapeHtml(user.name)}</strong><span>Email</span><strong>${escapeHtml(user.email)}</strong><span>Telepon</span><strong>${escapeHtml(user.phone || '-')}</strong><span>Peran</span><strong>${roleBadge(user.role)}</strong><span>Status</span><strong>${statusBadge(user.status)}</strong><span>Terdaftar</span><strong>${formatDate(user.created_at)}</strong><span>Toko</span><strong>${user.tenant ? `${escapeHtml(user.tenant.store_name)} (${escapeHtml(user.tenant.status)})` : 'Tidak memiliki toko'}</strong></div>`; detailDialog.showModal(); }
function openPassword(user) { document.querySelector('#password-user-id').value = user.id; document.querySelector('#password-user-label').textContent = `Akun: ${user.name} (${user.email})`; document.querySelector('#new-password').value = ''; document.querySelector('#password-message').textContent = ''; passwordDialog.showModal(); }

async function savePassword(event) { event.preventDefault(); try { await apiFetch(`/users/${document.querySelector('#password-user-id').value}/password`, { method: 'PATCH', body: JSON.stringify({ new_password: document.querySelector('#new-password').value }) }); passwordDialog.close(); message(pageMessage, 'Password berhasil diubah.'); } catch (error) { message(document.querySelector('#password-message'), error.message, true); } }
async function changeStatus(user) { const next = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'; if (!window.confirm(`${next === 'ACTIVE' ? 'Aktifkan' : 'Nonaktifkan'} akun ${user.name}?`)) return; try { await apiFetch(`/users/${user.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) }); message(pageMessage, 'Status pengguna berhasil diperbarui.'); await loadUsers(); } catch (error) { message(pageMessage, error.message, true); } }

userList.addEventListener('click', event => { const button = event.target.closest('[data-action]'); if (!button) return; const user = users.find(item => item.id === Number(button.dataset.id)); if (!user) return; if (button.dataset.action === 'detail') openDetail(user); if (button.dataset.action === 'edit') openEdit(user); if (button.dataset.action === 'password') openPassword(user); if (button.dataset.action === 'status') changeStatus(user); });
document.querySelector('#open-create').addEventListener('click', openCreate); userForm.addEventListener('submit', saveUser); document.querySelector('#password-form').addEventListener('submit', savePassword); document.querySelector('#user-role-input').addEventListener('change', toggleTenantField); document.querySelector('#role-filter').addEventListener('change', () => loadUsers(true)); document.querySelector('#status-filter').addEventListener('change', () => loadUsers(true)); document.querySelector('#reset-filters').addEventListener('click', () => { document.querySelector('#search').value = ''; document.querySelector('#role-filter').value = ''; document.querySelector('#status-filter').value = ''; loadUsers(true); }); document.querySelector('#search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => loadUsers(true), 300); }); document.querySelector('#previous-page').addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; loadUsers(); } }); document.querySelector('#next-page').addEventListener('click', () => { if (currentPage < totalPages) { currentPage += 1; loadUsers(); } }); document.querySelector('#menu-toggle').addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open')); document.querySelectorAll('[data-placeholder]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); message(pageMessage, `${link.dataset.placeholder} belum tersedia pada tahap ini.`); }));

async function checkAccess() { if (!localStorage.getItem('token')) { window.location.href = '../auth/login.html'; return false; } try { const result = await apiFetch('/auth/me'); if (result.user?.role !== 'SUPERADMIN') { redirectByRole(result.user?.role); return false; } const name = result.user.name || 'Superadmin'; document.querySelector('#user-name').textContent = name; document.querySelector('#avatar').textContent = name.charAt(0).toUpperCase(); localStorage.setItem('user', JSON.stringify(result.user)); await loadTenants(); return true; } catch (error) { logout(); return false; } }
checkAccess().then(allowed => { if (allowed) loadUsers(); });
