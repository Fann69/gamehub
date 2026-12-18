const { previewCheckout, createCheckoutOrder } = require('../services/checkoutService');

async function getCheckoutPreview(req, res) {
  if (req.user.role !== 'CUSTOMER') {
    return res.status(403).json({ success: false, message: 'Hanya customer yang dapat mengakses checkout.' });
  }

  try {
    const data = await previewCheckout(req.user.userId);
    return res.json({ success: true, data });
  } catch (error) {
    console.error('Checkout preview error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal memuat preview checkout.' });
  }
}

async function createCheckout(req, res) {
  if (req.user.role !== 'CUSTOMER') {
    return res.status(403).json({ success: false, message: 'Hanya customer yang dapat membuat pesanan.' });
  }

  try {
    const result = await createCheckoutOrder(req.user.userId, req.body || {});
    return res.status(result.status).json(result.payload);
  } catch (error) {
    console.error('Create checkout error:', error.message);
    return res.status(500).json({ success: false, message: 'Gagal membuat pesanan.' });
  }
}

module.exports = { getCheckoutPreview, createCheckout };
