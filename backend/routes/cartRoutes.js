const express = require('express');

const cartController = require('../controllers/cartController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const customerOnly = [authMiddleware, authorizeRoles('CUSTOMER')];

router.get('/cart', ...customerOnly, cartController.getCart);
router.get('/cart/count', ...customerOnly, cartController.getCartCount);
router.post('/cart/items', ...customerOnly, cartController.addToCart);
router.put('/cart/items/:id', ...customerOnly, cartController.updateCartItem);
router.delete('/cart/items/:id', ...customerOnly, cartController.removeCartItem);
router.delete('/cart', ...customerOnly, cartController.clearCart);

module.exports = router;
