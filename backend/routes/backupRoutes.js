const express = require('express');

const backupController = require('../controllers/backupController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const superadminOnly = [authMiddleware, authorizeRoles('SUPERADMIN')];

router.get('/admin/backups', ...superadminOnly, backupController.list);
router.post('/admin/backups', ...superadminOnly, backupController.create);
router.get('/admin/backups/:filename/download', ...superadminOnly, backupController.download);
router.post('/admin/backups/:filename/restore', ...superadminOnly, backupController.restore);
router.delete('/admin/backups/:filename', ...superadminOnly, backupController.remove);

module.exports = router;
