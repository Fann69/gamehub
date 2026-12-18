const express = require('express');
const controller = require('../controllers/reportController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const superadminOnly = [authMiddleware, authorizeRoles('SUPERADMIN')];

router.get('/admin/reports/summary', ...superadminOnly, controller.getSummary);
router.get('/admin/reports/sales', ...superadminOnly, controller.getSales);
router.get('/admin/reports/tenants', ...superadminOnly, controller.getTenants);
router.get('/admin/reports/games', ...superadminOnly, controller.getGames);
router.get('/admin/reports/payments', ...superadminOnly, controller.getPayments);
router.get('/admin/reports/customers', ...superadminOnly, controller.getCustomers);
router.get('/admin/reports/categories', ...superadminOnly, controller.getCategories);
router.get('/admin/reports/orders', ...superadminOnly, controller.getOrders);
router.get('/admin/reports/options', ...superadminOnly, controller.getOptions);
router.get('/admin/reports/export', ...superadminOnly, controller.exportOrders);

module.exports = router;
