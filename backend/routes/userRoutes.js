const express = require('express');

const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const superadminOnly = [authMiddleware, authorizeRoles('SUPERADMIN')];

router.get('/users', ...superadminOnly, userController.listUsers);
router.get('/users/:id', ...superadminOnly, userController.getUser);
router.post('/users', ...superadminOnly, userController.createUser);
router.put('/users/:id', ...superadminOnly, userController.updateUser);
router.patch('/users/:id/password', ...superadminOnly, userController.updatePassword);
router.patch('/users/:id/status', ...superadminOnly, userController.updateStatus);
router.delete('/users/:id', ...superadminOnly, userController.removeUser);

module.exports = router;
