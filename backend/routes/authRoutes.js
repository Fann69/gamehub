const express = require('express');

const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

router.post('/register', authController.register);
router.post('/register-seller', authController.registerSeller);
router.post('/login', authController.login);
router.get('/me', authMiddleware, authController.getCurrentUser);

router.get('/test', authMiddleware, (req, res) => {
  res.json({
    success: true,
    message: 'Authentication berhasil',
    user: req.user
  });
});

router.get('/test-superadmin', authMiddleware, authorizeRoles('SUPERADMIN'), (req, res) => {
  res.json({ success: true, message: 'Akses SUPERADMIN berhasil', user: req.user });
});

router.get('/test-admin', authMiddleware, authorizeRoles('SUPERADMIN', 'STORE_ADMIN'), (req, res) => {
  res.json({ success: true, message: 'Akses admin berhasil', user: req.user });
});

router.get('/test-customer', authMiddleware, authorizeRoles('CUSTOMER'), (req, res) => {
  res.json({ success: true, message: 'Akses customer berhasil', user: req.user });
});

module.exports = router;