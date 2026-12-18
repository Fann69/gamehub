const express = require('express');
const customerController = require('../controllers/customerController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

const customerOnly = [authMiddleware, authorizeRoles('CUSTOMER')];

router.get('/customer/dashboard/summary', ...customerOnly, customerController.getDashboardSummary);
router.get('/customer/profile', ...customerOnly, customerController.getProfile);
router.put('/customer/profile', ...customerOnly, customerController.updateProfile);
router.get('/customer/library', ...customerOnly, customerController.getLibrary);
router.get('/customer/orders/recent', ...customerOnly, customerController.getRecentOrders);
router.get('/customer/game-keys', ...customerOnly, customerController.getMyGameKeys);
router.post('/customer/open-store', ...customerOnly, customerController.openStore);
router.get('/customer/ewallets', ...customerOnly, customerController.getEwallets);
router.post('/customer/ewallets/link', ...customerOnly, customerController.linkEwallet);
router.delete('/customer/ewallets/:provider', ...customerOnly, customerController.unlinkEwallet);

module.exports = router;
