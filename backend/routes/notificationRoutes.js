const express = require('express');
const controller = require('../controllers/notificationController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
router.get('/notifications', authMiddleware, controller.listNotifications);
router.get('/notifications/unread-count', authMiddleware, controller.unreadCount);
router.patch('/notifications/read-all', authMiddleware, controller.markAllRead);
router.patch('/notifications/:id/read', authMiddleware, controller.markRead);
router.delete('/notifications/:id', authMiddleware, controller.deleteNotification);
router.get('/admin/activity-logs', authMiddleware, authorizeRoles('SUPERADMIN'), controller.listActivityLogs);

module.exports = router;
