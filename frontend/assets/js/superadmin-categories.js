const categoryList = document.querySelector('#category-list');
const categoryDialog = document.querySelector('#category-dialog');
const categoryForm = document.querySelector('#category-form');
const pageMessage = document.querySelector('#page-message');
const modalMessage = document.querySelector('#modal-message');
let categories = [];
let currentPage = 1;
let totalPages = 1;
let searchTimer;

function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character])); }
function message(element, text, error = false) { element.textContent = text; element.className = `form-message${error ? ' error' : ' success'}`; }
function statusBadge(value) { return `<span class="badge badge-${String(value).toLowerCase()}">${escapeHtml(value)}</span>`; }
function formatDate(value) { if (!value) return '-'; return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(String(value).replace(' ', 'T'))); }

function renderCategories() {
  document.querySelector('#result-count').textContent = `${categories.length} kategori pada halaman ini`;
  document.querySelector('#page-label').textContent = `Halaman ${currentPage} dari ${totalPages}`;
  document.querySelector('#previous-page').disabled = currentPage <= 1;
  document.querySelector('#next-page').disabled = currentPage >= totalPages;
  if (!categories.length) { categoryList.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada kategori.</td></tr>'; return; }
  categoryList.innerHTML = categories.map(category => `<tr><td><strong>${escapeHtml(category.name)}</strong><small>${escapeHtml(category.description || 'Tanpa deskripsi')}</small></td><td><code>${escapeHtml(category.slug)}</code></td><td><strong>${category.total_games}</strong> <span class="muted">game</span></td><td>${statusBadge(category.status)}</td><td>${formatDate(category.created_at)}</td><td><div class="row-actions"><button class="table-action" data-action="detail" data-id="${category.id}">Detail</button><button class="table-action" data-action="edit" data-id="${category.id}">Edit</button><button class="table-action" data-action="status" data-id="${category.id}">${category.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}</button><button class="table-action danger" data-action="delete" data-id="${category.id}">Hapus</button></div></td></tr>`).join('');
}

async function loadCategories(resetPage = false) {
  if (resetPage) currentPage = 1;
  categoryList.innerHTML = '<tr><td colspan="6" class="loading">Memuat data...</td></tr>';
  const params = new URLSearchParams({ page: currentPage, limit: 10, search: document.querySelector('#search').value.trim(), status: document.querySelector('#status-filter').value });
  try { const result = await apiFetch(`/categories?${params}`); categories = result.data || []; totalPages = Math.max(1, result.pagination?.totalPages || 1); renderCategories(); } catch (error) { message(pageMessage, error.message || 'Gagal memuat kategori.', true); categoryList.innerHTML = '<tr><td colspan="6" class="empty-state">Data gagal dimuat.</td></tr>'; }
}

function clearForm() { categoryForm.reset(); document.querySelector('#category-id').value = ''; document.querySelector('#modal-title').textContent = 'Tambah Kategori'; document.querySelector('#modal-eyebrow').textContent = 'NEW CATEGORY'; modalMessage.textContent = ''; }
function openCreate() { clearForm(); categoryDialog.showModal(); }
function openEdit(category) { clearForm(); document.querySelector('#category-id').value = category.id; document.querySelector('#category-name').value = category.name; document.querySelector('#category-description').value = category.description || ''; document.querySelector('#modal-title').textContent = 'Edit Kategori'; document.querySelector('#modal-eyebrow').textContent = 'EDIT CATEGORY'; categoryDialog.showModal(); }

async function saveCategory(event) { event.preventDefault(); const id = document.querySelector('#category-id').value; const payload = { name: document.querySelector('#category-name').value, description: document.querySelector('#category-description').value }; try { await apiFetch(id ? `/categories/${id}` : '/categories', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); categoryDialog.close(); message(pageMessage, id ? 'Kategori berhasil diperbarui.' : 'Kategori berhasil dibuat.'); await loadCategories(); } catch (error) { message(modalMessage, error.message, true); } }
function openDetail(category) { document.querySelector('#detail-content').innerHTML = `<span>Nama</span><strong>${escapeHtml(category.name)}</strong><span>Slug</span><strong><code>${escapeHtml(category.slug)}</code></strong><span>Deskripsi</span><strong>${escapeHtml(category.description || '-')}</strong><span>Status</span><strong>${statusBadge(category.status)}</strong><span>Jumlah game</span><strong>${category.total_games} game</strong><span>Dibuat</span><strong>${formatDate(category.created_at)}</strong><span>Diubah</span><strong>${formatDate(category.updated_at)}</strong>`; document.querySelector('#detail-dialog').showModal(); }
async function changeStatus(category) { const next = category.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'; try { await apiFetch(`/categories/${category.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) }); message(pageMessage, 'Status kategori berhasil diperbarui.'); await loadCategories(); } catch (error) { message(pageMessage, error.message, true); } }
async function deleteCategory(category) { const warning = category.total_games > 0 ? `Kategori sedang digunakan oleh ${category.total_games} game dan tidak dapat dihapus.` : `Hapus kategori ${category.name}?`; if (category.total_games > 0) { message(pageMessage, warning, true); return; } if (!window.confirm(warning)) return; try { await apiFetch(`/categories/${category.id}`, { method: 'DELETE' }); message(pageMessage, 'Kategori berhasil dihapus.'); await loadCategories(); } catch (error) { message(pageMessage, error.message, true); } }

categoryList.addEventListener('click', event => { const button = event.target.closest('[data-action]'); if (!button) return; const category = categories.find(item => item.id === Number(button.dataset.id)); if (!category) return; if (button.dataset.action === 'detail') openDetail(category); if (button.dataset.action === 'edit') openEdit(category); if (button.dataset.action === 'status') changeStatus(category); if (button.dataset.action === 'delete') deleteCategory(category); });
document.querySelector('#open-create').addEventListener('click', openCreate); categoryForm.addEventListener('submit', saveCategory); document.querySelector('#status-filter').addEventListener('change', () => loadCategories(true)); document.querySelector('#reset-filters').addEventListener('click', () => { document.querySelector('#search').value = ''; document.querySelector('#status-filter').value = ''; loadCategories(true); }); document.querySelector('#search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => loadCategories(true), 300); }); document.querySelector('#previous-page').addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; loadCategories(); } }); document.querySelector('#next-page').addEventListener('click', () => { if (currentPage < totalPages) { currentPage += 1; loadCategories(); } }); document.querySelector('#menu-toggle').addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open')); document.querySelectorAll('[data-placeholder]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); message(pageMessage, `${link.dataset.placeholder} belum tersedia pada tahap ini.`); }));

async function checkAccess() { if (!localStorage.getItem('token')) { window.location.href = '../auth/login.html'; return false; } try { const result = await apiFetch('/auth/me'); if (result.user?.role !== 'SUPERADMIN') { redirectByRole(result.user?.role); return false; } const name = result.user.name || 'Superadmin'; document.querySelector('#user-name').textContent = name; document.querySelector('#avatar').textContent = name.charAt(0).toUpperCase(); localStorage.setItem('user', JSON.stringify(result.user)); return true; } catch (error) { logout(); return false; } }
checkAccess().then(allowed => { if (allowed) loadCategories(); });
