const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const messageEl = document.querySelector('#message');

function showMessage(text, isError = false) {
  messageEl.textContent = text;
  messageEl.className = `message${isError ? ' error' : ''}`;
}

async function loadBackupsAndTables() {
  const backupsBody = document.querySelector('#backups-body');
  const tablesBody = document.querySelector('#db-tables-body');
  try {
    const res = await apiFetch('/admin/backups');
    const data = res.data || {};
    const backups = data.backups || [];
    const overview = data.overview || {};
    const tables = overview.tables || [];

    document.querySelector('#db-objects-count').textContent = `${overview.total_objects ?? tables.length} Objek`;
    document.querySelector('#db-name-label').textContent = `Database: ${overview.database || 'game_marketplace'}`;
    document.querySelector('#backup-count').textContent = `${backups.length} file`;
    document.querySelector('#tables-count').textContent = `${tables.length} objek`;

    backupsBody.innerHTML = backups.length ? backups.map((file) => `
      <tr>
        <td><code>${esc(file.filename)}</code></td>
        <td>${file.size_kb} KB</td>
        <td>${esc(file.created_at)}</td>
        <td>
          <div class="row-actions">
            <button class="table-action" data-bk-action="download" data-file="${esc(file.filename)}">Download</button>
            <button class="table-action" data-bk-action="restore" data-file="${esc(file.filename)}">Restore</button>
            <button class="table-action danger" data-bk-action="delete" data-file="${esc(file.filename)}">Hapus</button>
          </div>
        </td>
      </tr>
    `).join('') : '<tr><td colspan="4" class="empty">Belum ada snapshot backup. Klik "+ Buat Backup SQL" untuk membuat snapshot pertama.</td></tr>';

    tablesBody.innerHTML = tables.length ? tables.map((tbl) => `
      <tr>
        <td><code>${esc(tbl.table_name)}</code></td>
        <td><span class="badge ${tbl.table_type === 'VIEW' ? 'badge-draft' : 'badge-active'}">${esc(tbl.table_type)}</span></td>
        <td>${esc(tbl.engine)}</td>
        <td>${Number(tbl.approx_rows || 0).toLocaleString('id-ID')}</td>
        <td>${tbl.size_kb} KB</td>
      </tr>
    `).join('') : '<tr><td colspan="5" class="empty">Tidak ada objek basis data.</td></tr>';
  } catch (error) {
    showMessage(error.message || 'Gagal memuat data backup.', true);
  }
}

async function loadAuditLogs() {
  const body = document.querySelector('#audit-logs-body');
  try {
    const res = await apiFetch('/admin/activity-logs?limit=25');
    const logs = res.data || [];
    document.querySelector('#audit-count').textContent = `${logs.length} log terbaru`;
    body.innerHTML = logs.length ? logs.map((log) => `
      <tr>
        <td>${esc(log.created_at)}</td>
        <td>${esc(log.user_name || log.user_email || 'Sistem')}</td>
        <td><code>${esc(log.action)}</code></td>
        <td>${esc(log.entity_type || '-')} ${log.entity_id ? `#${log.entity_id}` : ''}</td>
        <td>${esc(log.description)}</td>
      </tr>
    `).join('') : '<tr><td colspan="5" class="empty">Belum ada aktivitas tercatat.</td></tr>';
  } catch (error) {
    body.innerHTML = `<tr><td colspan="5" class="empty">${esc(error.message)}</td></tr>`;
  }
}

document.querySelector('#create-backup-btn').addEventListener('click', async () => {
  const btn = document.querySelector('#create-backup-btn');
  const label = document.querySelector('#backup-label').value.trim();
  btn.disabled = true;
  try {
    const res = await apiFetch('/admin/backups', {
      method: 'POST',
      body: JSON.stringify({ label })
    });
    document.querySelector('#backup-label').value = '';
    showMessage(res.message || 'Backup berhasil dibuat.');
    await Promise.all([loadBackupsAndTables(), loadAuditLogs()]);
  } catch (error) {
    showMessage(error.message || 'Gagal membuat backup.', true);
  } finally {
    btn.disabled = false;
  }
});

document.querySelector('#backups-body').addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-bk-action]');
  if (!btn) return;
  const action = btn.dataset.bkAction;
  const filename = btn.dataset.file;

  if (action === 'download') {
    const token = localStorage.getItem('token');
    const apiBase = window.API_BASE_URL || '/api';
    const res = await fetch(`${apiBase}/admin/backups/${encodeURIComponent(filename)}/download`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      showMessage('Gagal mengunduh file backup.', true);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }

  if (action === 'restore') {
    if (!window.confirm(`Yakin ingin memulihkan seluruh database dari ${filename}? Data setelah snapshot ini akan ditimpa.`)) return;
    try {
      const res = await apiFetch(`/admin/backups/${encodeURIComponent(filename)}/restore`, { method: 'POST' });
      showMessage(res.message || 'Database berhasil dipulihkan.');
      await Promise.all([loadBackupsAndTables(), loadAuditLogs()]);
    } catch (error) {
      showMessage(error.message || 'Gagal memulihkan database.', true);
    }
    return;
  }

  if (action === 'delete') {
    if (!window.confirm(`Hapus file backup ${filename}?`)) return;
    try {
      const res = await apiFetch(`/admin/backups/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      showMessage(res.message || 'Backup dihapus.');
      await loadBackupsAndTables();
    } catch (error) {
      showMessage(error.message || 'Gagal menghapus backup.', true);
    }
  }
});

document.querySelector('#menu-toggle').addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open'));

async function boot() {
  if (!localStorage.getItem('token')) {
    window.location.href = '../auth/login.html';
    return;
  }
  try {
    const me = await apiFetch('/auth/me');
    if (me.user.role !== 'SUPERADMIN') return redirectByRole(me.user.role);
    document.querySelector('#user-name').textContent = me.user.name;
    document.querySelector('#avatar').textContent = me.user.name[0].toUpperCase();
    await Promise.all([loadBackupsAndTables(), loadAuditLogs()]);
  } catch (error) {
    logout();
  }
}

boot();
