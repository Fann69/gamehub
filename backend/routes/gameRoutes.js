const express = require('express');

const gameController = require('../controllers/gameController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const adminRoles = [authMiddleware, authorizeRoles('SUPERADMIN', 'STORE_ADMIN')];

router.get('/public/games', gameController.listPublicGames);
router.get('/public/games/:id', gameController.getPublicGame);
router.get('/games/my-store', authMiddleware, authorizeRoles('STORE_ADMIN'), gameController.listMyStoreGames);
router.get('/games', authMiddleware, authorizeRoles('SUPERADMIN'), gameController.listGames);
router.get('/games/:id', ...adminRoles, gameController.getGame);
router.post('/games', ...adminRoles, gameController.createGame);
router.put('/games/:id', ...adminRoles, gameController.updateGame);
router.patch('/games/:id/status', ...adminRoles, gameController.updateStatus);
router.delete('/games/:id', ...adminRoles, gameController.deleteGame);

module.exports = router;
