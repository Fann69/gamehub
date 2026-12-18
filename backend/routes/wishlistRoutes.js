const express = require('express');
const wishlistController = require('../controllers/wishlistController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const customerOnly = [authMiddleware, authorizeRoles('CUSTOMER')];

router.get('/wishlist', ...customerOnly, wishlistController.listWishlist);
router.get('/wishlist/count', ...customerOnly, wishlistController.getWishlistCount);
router.get('/wishlist/check/:gameId', ...customerOnly, wishlistController.checkWishlist);
router.post('/wishlist', ...customerOnly, wishlistController.addWishlist);
router.delete('/wishlist/:gameId', ...customerOnly, wishlistController.removeWishlist);

module.exports = router;