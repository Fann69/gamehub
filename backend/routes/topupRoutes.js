const express = require('express');

const topupController = require('../controllers/topupController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { resolveTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();

router.get('/public/topup/games', topupController.listPublicGames);
router.get('/public/topup/games/:idOrSlug', topupController.getPublicGameDetail);

router.post('/topup/orders', authMiddleware, authorizeRoles('CUSTOMER'), topupController.createOrder);
router.get('/topup/orders/my', authMiddleware, authorizeRoles('CUSTOMER'), topupController.listMyOrders);
router.get('/topup/orders/:id', authMiddleware, authorizeRoles('CUSTOMER'), topupController.getMyOrder);
router.post('/topup/orders/:id/confirm-submitted', authMiddleware, authorizeRoles('CUSTOMER'), topupController.confirmSubmitted);

router.get('/store/topup/packages', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.listStorePackages);
router.post('/store/topup/packages', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.createStorePackage);
router.put('/store/topup/packages/:id', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.updateStorePackage);
router.delete('/store/topup/packages/:id', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.deleteStorePackage);

router.get('/store/topup/orders', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.listStoreOrders);
router.get('/store/topup/orders/:id', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.getStoreOrder);
router.post('/store/topup/orders/:id/approve', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.approveStoreOrder);
router.post('/store/topup/orders/:id/reject', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, topupController.rejectStoreOrder);

router.get('/admin/topup/games', authMiddleware, authorizeRoles('SUPERADMIN'), topupController.listAdminGames);
router.get('/admin/topup/orders', authMiddleware, authorizeRoles('SUPERADMIN'), topupController.listAdminOrders);

module.exports = router;
