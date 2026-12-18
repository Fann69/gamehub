const express = require('express');

const reviewController = require('../controllers/reviewController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { resolveTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();
const customerOnly = [authMiddleware, authorizeRoles('CUSTOMER')];
const superadminOnly = [authMiddleware, authorizeRoles('SUPERADMIN')];
const storeAdminOnly = [authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant];

router.get('/games/:gameId/reviews', reviewController.listPublicReviews);
router.get('/games/:gameId/rating', reviewController.getRatingSummary);
router.post('/reviews', ...customerOnly, reviewController.createReview);
router.get('/reviews/my', ...customerOnly, reviewController.listMyReviews);
router.put('/reviews/:id', ...customerOnly, reviewController.updateReview);
router.delete('/reviews/:id', ...customerOnly, reviewController.deleteReview);
router.get('/admin/reviews', ...superadminOnly, reviewController.listAdminReviews);
router.patch('/admin/reviews/:id/approve', ...superadminOnly, reviewController.approveReview);
router.patch('/admin/reviews/:id/reject', ...superadminOnly, reviewController.rejectReview);
router.delete('/admin/reviews/:id', ...superadminOnly, reviewController.deleteAdminReview);
router.get('/store/reviews', ...storeAdminOnly, reviewController.listStoreReviews);

module.exports = router;