const express = require('express');

const tenantController = require('../controllers/tenantController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { resolveTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();

router.get('/public/tenants', tenantController.listPublicTenants);

router.get('/tenants/my-store', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, tenantController.getMyStore);
router.put('/tenants/my-store', authMiddleware, authorizeRoles('STORE_ADMIN'), resolveTenant, tenantController.updateMyStore);

router.use('/tenants', authMiddleware, authorizeRoles('SUPERADMIN'));
router.get('/tenants', tenantController.listTenants);
router.get('/tenants/:id', tenantController.getTenant);
router.post('/tenants', tenantController.createTenant);
router.put('/tenants/:id', tenantController.updateTenant);
router.patch('/tenants/:id/status', tenantController.updateTenantStatus);
router.delete('/tenants/:id', tenantController.removeTenant);
router.post('/tenants/:tenantId/admin', tenantController.createTenantAdmin);
router.get('/tenants/:tenantId/admin', tenantController.listTenantAdmins);

module.exports = router;