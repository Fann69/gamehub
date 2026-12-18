const express = require('express');

const dashboardController = require('../controllers/storeDashboardController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { resolveTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();
const storeAdminOnly = [authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant];

router.get('/store/dashboard/summary', ...storeAdminOnly, dashboardController.getSummary);
router.get('/store/dashboard/sales', ...storeAdminOnly, dashboardController.getSales);
router.get('/store/dashboard/top-games', ...storeAdminOnly, dashboardController.getTopGames);
router.get('/store/dashboard/recent-orders', ...storeAdminOnly, dashboardController.getRecentOrders);
router.get('/store/dashboard/inventory', ...storeAdminOnly, dashboardController.getInventory);

module.exports = router;
