const express = require('express');

const gameKeyController = require('../controllers/gameKeyController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const adminOnly = [authMiddleware, authorizeRoles('SUPERADMIN', 'STORE_ADMIN')];

router.get('/game-keys', ...adminOnly, gameKeyController.listKeys);
router.get('/game-keys/my-store', authMiddleware, authorizeRoles('STORE_ADMIN'), gameKeyController.listMyStoreKeys);
router.get('/game-keys/stats', ...adminOnly, gameKeyController.getStats);
router.get('/game-keys/:id', ...adminOnly, gameKeyController.getKey);
router.post('/game-keys', ...adminOnly, gameKeyController.createKey);
router.post('/game-keys/bulk', ...adminOnly, gameKeyController.bulkCreateKeys);
router.post('/game-keys/:id/reveal', ...adminOnly, gameKeyController.revealKey);
router.delete('/game-keys/:id', ...adminOnly, gameKeyController.deleteKey);

module.exports = router;
