const body = document.querySelector('#reviews-body');
const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));

async function loadReviews() {
  const query = new URLSearchParams({ game_id: document.querySelector('#game-id').value, status: document.querySelector('#status').value, rating: document.querySelector('#rating').value, limit: 20 });
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'STORE_ADMIN') return redirectByRole(me.user.role);
    const result = await apiFetch(`/store/reviews?${query}`);
    const rows = result.data || [];
    body.innerHTML = rows.length ? rows.map((review) => `<tr><td>${escapeHtml(review.reviewer_name)}</td><td>${escapeHtml(review.game_name)}</td><td>${'★'.repeat(review.rating)}</td><td>${escapeHtml(review.comment || '-')}</td><td><span class="badge ${review.status.toLowerCase()}">${review.status}</span></td><td>${review.created_at}</td></tr>`).join('') : '<tr><td colspan="6">Belum ada review.</td></tr>';
  } catch (error) { body.innerHTML = `<tr><td colspan="6">${error.message}</td></tr>`; }
}

document.querySelector('#load').addEventListener('click', loadReviews);
loadReviews();
