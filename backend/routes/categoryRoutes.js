const express = require('express');

const categoryController = require('../controllers/categoryController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();
const superadminOnly = [authMiddleware, authorizeRoles('SUPERADMIN')];

router.get('/public/categories', categoryController.listPublicCategories);
router.get('/categories', ...superadminOnly, categoryController.listCategories);
router.get('/categories/:id', ...superadminOnly, categoryController.getCategory);
router.post('/categories', ...superadminOnly, categoryController.createCategory);
router.put('/categories/:id', ...superadminOnly, categoryController.updateCategory);
router.patch('/categories/:id/status', ...superadminOnly, categoryController.updateCategoryStatus);
router.delete('/categories/:id', ...superadminOnly, categoryController.deleteCategory);

module.exports = router;
