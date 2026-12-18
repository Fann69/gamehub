const express = require('express');
const cors = require('cors');
const path = require('path');
const authRoutes = require('./routes/authRoutes');
const tenantRoutes = require('./routes/tenantRoutes');
const superadminDashboardRoutes = require('./routes/superadminDashboardRoutes');
const userRoutes = require('./routes/userRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const gameRoutes = require('./routes/gameRoutes');
const gameKeyRoutes = require('./routes/gameKeyRoutes');
const cartRoutes = require('./routes/cartRoutes');
const checkoutRoutes = require('./routes/checkoutRoutes');
const orderRoutes = require('./routes/orderRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const customerRoutes = require('./routes/customerRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const storeDashboardRoutes = require('./routes/storeDashboardRoutes');
const topupRoutes = require('./routes/topupRoutes');
const backupRoutes = require('./routes/backupRoutes');

const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../frontend')));
app.get('/public/game-detail.html', (req, res) => {
  const query = new URLSearchParams(req.query).toString();
  return res.redirect(`/pages/public/game-detail.html${query ? `?${query}` : ''}`);
});

app.use('/api/auth', authRoutes);
app.use('/api', tenantRoutes);
app.use('/api', superadminDashboardRoutes);
app.use('/api', userRoutes);
app.use('/api', categoryRoutes);
app.use('/api', gameRoutes);
app.use('/api', gameKeyRoutes);
app.use('/api', cartRoutes);
app.use('/api', checkoutRoutes);
app.use('/api', orderRoutes);
app.use('/api', paymentRoutes);
app.use('/api', customerRoutes);
app.use('/api', reviewRoutes);
app.use('/api', wishlistRoutes);
app.use('/api', notificationRoutes);
app.use('/api', reportRoutes);
app.use('/api', storeDashboardRoutes);
app.use('/api', topupRoutes);
app.use('/api', backupRoutes);

app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Game Marketplace API is running'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'API is healthy'
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint tidak ditemukan.'
  });
});

app.use((error, req, res, next) => {
  console.error('Unhandled server error:', error.message);
  res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada server.'
  });
});

module.exports = app;
