const body = document.querySelector('#reviews-body');
const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));

async function loadReviews() {
  const query = new URLSearchParams({ search: document.querySelector('#search').value, status: document.querySelector('#status').value, rating: document.querySelector('#rating').value, limit: 20 });
  try {
    const result = await apiFetch(`/admin/reviews?${query}`);
    const rows = result.data || [];
    body.innerHTML = rows.length ? rows.map((review) => `<tr><td>${escapeHtml(review.reviewer_name)}</td><td>${escapeHtml(review.game_name)}</td><td>${escapeHtml(review.store_name)}</td><td>${'★'.repeat(review.rating)}</td><td>${escapeHtml(review.comment || '-')}</td><td><span class="badge ${review.status.toLowerCase()}">${review.status}</span></td><td>${review.created_at}</td><td class="actions"><button data-action="approve" data-id="${review.id}">Approve</button><button data-action="reject" data-id="${review.id}">Reject</button><button data-action="delete" data-id="${review.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="8">Belum ada review.</td></tr>';
  } catch (error) { body.innerHTML = `<tr><td colspan="8">${error.message}</td></tr>`; }
}

body.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  if (button.dataset.action === 'delete' && !window.confirm('Hapus review ini?')) return;
  const endpoints = { approve: `/admin/reviews/${button.dataset.id}/approve`, reject: `/admin/reviews/${button.dataset.id}/reject`, delete: `/admin/reviews/${button.dataset.id}` };
  try { await apiFetch(endpoints[button.dataset.action], { method: button.dataset.action === 'delete' ? 'DELETE' : 'PATCH' }); await loadReviews(); } catch (error) { window.alert(error.message); }
});
document.querySelector('#load').addEventListener('click', loadReviews);
loadReviews();
