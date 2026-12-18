const paymentService = require('../services/paymentService');

async function getPaymentByOrder(req, res) {
  try {
    const orderId = Number(req.params.orderId);
    if (!orderId || orderId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pesanan tidak valid.' });
    }

    const result = await paymentService.getOrderPaymentByOrderId(orderId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get payment by order error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat status pembayaran.' });
  }
}

async function createPayment(req, res) {
  try {
    const result = await paymentService.createPaymentForOrder(req.user.userId, req.body || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Create payment error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal membuat pembayaran.' });
  }
}

async function confirmPaymentSubmitted(req, res) {
  try {
    const paymentId = Number(req.params.id);
    if (!paymentId || paymentId <= 0) return res.status(400).json({ success: false, message: 'ID pembayaran tidak valid.' });
    const result = await paymentService.confirmPaymentSubmitted(paymentId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Confirm payment submitted error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengirim konfirmasi pembayaran.' });
  }
}

async function simulateSuccess(req, res) {
  try {
    const paymentId = Number(req.params.id);
    if (!paymentId || paymentId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pembayaran tidak valid.' });
    }

    const result = await paymentService.processSuccessfulPayment(paymentId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Simulate payment success error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mensimulasikan pembayaran berhasil.' });
  }
}

async function simulateFailed(req, res) {
  try {
    const paymentId = Number(req.params.id);
    if (!paymentId || paymentId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pembayaran tidak valid.' });
    }

    const result = await paymentService.processFailedPayment(paymentId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Simulate payment failed error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mensimulasikan pembayaran gagal.' });
  }
}

async function simulateStoreSuccess(req, res) {
  try {
    const paymentId = Number(req.params.id);
    if (!paymentId || paymentId <= 0) return res.status(400).json({ success: false, message: 'ID pembayaran tidak valid.' });
    const result = await paymentService.processSuccessfulPayment(paymentId, null, req.tenantId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Store payment success error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengonfirmasi pembayaran.' });
  }
}

async function simulateStoreFailed(req, res) {
  try {
    const paymentId = Number(req.params.id);
    if (!paymentId || paymentId <= 0) return res.status(400).json({ success: false, message: 'ID pembayaran tidak valid.' });
    const result = await paymentService.processFailedPayment(paymentId, null, req.tenantId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Store payment failed error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal menolak pembayaran.' });
  }
}

async function getOrderKeys(req, res) {
  try {
    const orderId = Number(req.params.orderId);
    if (!orderId || orderId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pesanan tidak valid.' });
    }

    const result = await paymentService.getOrderKeysForCustomer(orderId, req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get order keys error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal mengambil game key.' });
  }
}

async function getMyGameKeys(req, res) {
  try {
    const result = await paymentService.getMyPurchasedKeys(req.user.userId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get my game keys error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat game key Anda.' });
  }
}

async function listAdminPayments(req, res) {
  try {
    const result = await paymentService.listAdminPayments(req.query || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('List admin payments error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat pembayaran admin.' });
  }
}

async function getAdminPaymentById(req, res) {
  try {
    const paymentId = Number(req.params.id);
    if (!paymentId || paymentId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pembayaran tidak valid.' });
    }

    const result = await paymentService.getAdminPaymentById(paymentId);
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Get admin payment by id error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat detail pembayaran.' });
  }
}

module.exports = {
  getPaymentByOrder,
  createPayment,
  confirmPaymentSubmitted,
  simulateSuccess,
  simulateFailed,
  simulateStoreSuccess,
  simulateStoreFailed,
  getOrderKeys,
  getMyGameKeys,
  listAdminPayments,
  getAdminPaymentById
};
