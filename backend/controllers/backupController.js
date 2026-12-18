const backupService = require('../services/backupService');

async function list(req, res) {
  try {
    const result = await backupService.listBackups();
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List backups error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar backup.' });
  }
}

async function create(req, res) {
  try {
    const result = await backupService.createDatabaseBackup(req.user.userId, req.body?.label);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Create backup error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal membuat backup.' });
  }
}

async function download(req, res) {
  const resolved = backupService.resolveSafeBackupPath(req.params.filename);
  if (!resolved) {
    return res.status(400).json({ success: false, message: 'Nama file backup tidak valid.' });
  }
  const fs = require('node:fs');
  if (!fs.existsSync(resolved.full)) {
    return res.status(404).json({ success: false, message: 'File backup tidak ditemukan.' });
  }
  return res.download(resolved.full, resolved.safeName);
}

async function restore(req, res) {
  const resolved = backupService.resolveSafeBackupPath(req.params.filename);
  if (!resolved) {
    return res.status(400).json({ success: false, message: 'Nama file backup tidak valid.' });
  }
  try {
    const result = await backupService.restoreDatabaseFromBackup(resolved.safeName, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Restore backup error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memulihkan backup.' });
  }
}

async function remove(req, res) {
  const resolved = backupService.resolveSafeBackupPath(req.params.filename);
  if (!resolved) {
    return res.status(400).json({ success: false, message: 'Nama file backup tidak valid.' });
  }
  const result = backupService.deleteBackupFile(resolved.safeName);
  return res.status(result.status).json(result.payload);
}

module.exports = { list, create, download, restore, remove };
