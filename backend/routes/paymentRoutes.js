const express = require('express');

const paymentController = require('../controllers/paymentController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { resolveTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();

router.get('/payments/order/:orderId', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.getPaymentByOrder);
router.post('/payments', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.createPayment);
router.post('/payments/:id/confirm-submitted', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.confirmPaymentSubmitted);
router.post('/payments/:id/simulate-success', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.simulateSuccess);
router.post('/payments/:id/simulate-failed', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.simulateFailed);
router.post('/store/payments/:id/simulate-success', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, paymentController.simulateStoreSuccess);
router.post('/store/payments/:id/simulate-failed', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, paymentController.simulateStoreFailed);
router.get('/orders/:orderId/keys', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.getOrderKeys);
router.get('/my/game-keys', authMiddleware, authorizeRoles('CUSTOMER'), paymentController.getMyGameKeys);

router.get('/admin/payments', authMiddleware, authorizeRoles('SUPERADMIN'), paymentController.listAdminPayments);
router.get('/admin/payments/:id', authMiddleware, authorizeRoles('SUPERADMIN'), paymentController.getAdminPaymentById);

module.exports = router;
