const express = require('express');

const checkoutController = require('../controllers/checkoutController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/checkout/preview', authMiddleware, authorizeRoles('CUSTOMER'), checkoutController.getCheckoutPreview);
router.post('/checkout', authMiddleware, authorizeRoles('CUSTOMER'), checkoutController.createCheckout);

module.exports = router;
