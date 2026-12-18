const topupService = require('../services/topupService');

function parsePositiveId(raw) {
  const id = Number.parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function listPublicGames(req, res) {
  try {
    const result = await topupService.listPublicTopupGames(req.query || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List public topup games error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar game top up.' });
  }
}

async function getPublicGameDetail(req, res) {
  try {
    const result = await topupService.getPublicTopupGameDetail(req.params.idOrSlug, req.query.tenant_id);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get public topup game detail error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat detail top up game.' });
  }
}

async function createOrder(req, res) {
  try {
    const result = await topupService.createTopupOrder(req.user.userId, req.body || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Create topup order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal membuat order top up.' });
  }
}

async function listMyOrders(req, res) {
  try {
    const result = await topupService.listCustomerTopupOrders(req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List customer topup orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat riwayat top up.' });
  }
}

async function getMyOrder(req, res) {
  const orderId = parsePositiveId(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: 'ID order top up tidak valid.' });
  try {
    const result = await topupService.getCustomerTopupOrderById(orderId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get customer topup order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat detail order top up.' });
  }
}

async function confirmSubmitted(req, res) {
  const orderId = parsePositiveId(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: 'ID order top up tidak valid.' });
  try {
    const result = await topupService.confirmTopupPaymentSubmitted(orderId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Confirm topup payment submitted error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengirim konfirmasi pembayaran top up.' });
  }
}

async function listStorePackages(req, res) {
  try {
    const result = await topupService.listStoreTopupPackages(req.tenantId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List store topup packages error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat paket top up toko.' });
  }
}

async function createStorePackage(req, res) {
  try {
    const result = await topupService.createStoreTopupPackage(req.tenantId, req.body || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Create store topup package error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal membuat paket top up.' });
  }
}

async function updateStorePackage(req, res) {
  const packageId = parsePositiveId(req.params.id);
  if (!packageId) return res.status(400).json({ success: false, message: 'ID paket top up tidak valid.' });
  try {
    const result = await topupService.updateStoreTopupPackage(req.tenantId, packageId, req.body || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Update store topup package error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui paket top up.' });
  }
}

async function deleteStorePackage(req, res) {
  const packageId = parsePositiveId(req.params.id);
  if (!packageId) return res.status(400).json({ success: false, message: 'ID paket top up tidak valid.' });
  try {
    const result = await topupService.deleteStoreTopupPackage(req.tenantId, packageId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Delete store topup package error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menghapus paket top up.' });
  }
}

async function listStoreOrders(req, res) {
  try {
    const result = await topupService.listStoreTopupOrders(req.tenantId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List store topup orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat order top up toko.' });
  }
}

async function getStoreOrder(req, res) {
  const orderId = parsePositiveId(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: 'ID order top up tidak valid.' });
  try {
    const result = await topupService.getStoreTopupOrderById(req.tenantId, orderId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get store topup order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat detail order top up toko.' });
  }
}

async function approveStoreOrder(req, res) {
  const orderId = parsePositiveId(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: 'ID order top up tidak valid.' });
  try {
    const result = await topupService.processStoreTopupDecision(
      req.tenantId,
      orderId,
      'approve',
      req.user.userId,
      req.body?.delivery_ref
    );
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Approve store topup order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menyelesaikan order top up.' });
  }
}

async function rejectStoreOrder(req, res) {
  const orderId = parsePositiveId(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: 'ID order top up tidak valid.' });
  try {
    const result = await topupService.processStoreTopupDecision(req.tenantId, orderId, 'reject', req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Reject store topup order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menolak order top up.' });
  }
}

async function listAdminGames(req, res) {
  try {
    const result = await topupService.listAdminTopupGames();
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List admin topup games error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar game top up.' });
  }
}

async function listAdminOrders(req, res) {
  try {
    const result = await topupService.listAdminTopupOrders();
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List admin topup orders error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar order top up.' });
  }
}

module.exports = {
  listPublicGames,
  getPublicGameDetail,
  createOrder,
  listMyOrders,
  getMyOrder,
  confirmSubmitted,
  listStorePackages,
  createStorePackage,
  updateStorePackage,
  deleteStorePackage,
  listStoreOrders,
  getStoreOrder,
  approveStoreOrder,
  rejectStoreOrder,
  listAdminGames,
  listAdminOrders
};
