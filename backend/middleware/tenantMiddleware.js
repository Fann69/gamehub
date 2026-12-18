const Tenant = require('../models/Tenant');

async function resolveTenant(req, res, next) {
  try {
    const tenantId = await Tenant.getTenantIdByUserId(req.user.userId);

    if (!tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Akun admin belum terhubung dengan toko'
      });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'Akun admin belum terhubung dengan toko'
      });
    }

    req.tenantId = tenantId;
    req.tenant = { id: tenantId };
    req.tenantDetails = tenant;
    return next();
  } catch (error) {
    console.error('Tenant middleware error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil toko user'
    });
  }
}

const getUserTenant = resolveTenant;

module.exports = { resolveTenant, getUserTenant };