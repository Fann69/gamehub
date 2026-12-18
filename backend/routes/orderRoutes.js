const express = require('express');

const orderController = require('../controllers/orderController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { resolveTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();

router.get('/orders/my-orders', authMiddleware, authorizeRoles('CUSTOMER'), orderController.listMyOrders);
router.get('/orders/:id', authMiddleware, authorizeRoles('CUSTOMER'), orderController.getMyOrder);

router.get('/store/orders', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, orderController.listStoreOrders);
router.get('/store/orders/:id', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, orderController.getStoreOrder);

router.get('/admin/orders', authMiddleware, authorizeRoles('SUPERADMIN'), orderController.listAdminOrders);
router.get('/admin/orders/:id', authMiddleware, authorizeRoles('SUPERADMIN'), orderController.getAdminOrder);

module.exports = router;
