const express = require('express');

const dashboardController = require('../controllers/superadminDashboardController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const superadminOnly = [authMiddleware, authorizeRoles('SUPERADMIN')];

router.get('/superadmin/dashboard/summary', ...superadminOnly, dashboardController.getDashboardSummary);
router.get('/superadmin/dashboard/sales', ...superadminOnly, dashboardController.getSales);
router.get('/superadmin/dashboard/tenants', ...superadminOnly, dashboardController.getTenants);
router.get('/superadmin/dashboard/recent-orders', ...superadminOnly, dashboardController.getRecentOrders);
router.get('/superadmin/dashboard/top-games', ...superadminOnly, dashboardController.getTopGames);
router.get('/superadmin/dashboard/top-stores', ...superadminOnly, dashboardController.getTopStores);

module.exports = router;
