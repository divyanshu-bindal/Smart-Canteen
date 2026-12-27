const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { pool, testConnection } = require('./config/db');
const { startOrderExpiryJob } = require('./services/orderExpiryService');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const menuRoutes = require('./routes/menuRoutes');
const orderRoutes = require('./routes/orderRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Allow requests from our React frontend
app.use(
  cors({
    origin: FRONTEND_URL,
  })
);

// Parse incoming JSON request bodies
app.use(express.json());

// Simple health-check route to confirm the API server is running
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'JIET Canteen API is running',
  });
});

// Read-only database health-check route
app.get('/api/health/db', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT DATABASE() AS db, VERSION() AS version'
    );
    res.json({
      status: 'ok',
      database: rows[0].db,
      mysqlVersion: rows[0].version,
      message: 'Database connection successful',
    });
  } catch (error) {
    console.error('Database health check failed:', error.code || error.message);
    res.status(503).json({
      status: 'error',
      message: 'Database connection failed',
    });
  }
});

// Authentication & RBAC routes
app.use('/api/auth', authRoutes);

// Admin dashboard routes (JWT + admin RBAC protected)
app.use('/api/admin', adminRoutes);

// Menu routes (public read)
app.use('/api/menu', menuRoutes);

// Order routes
app.use('/api/orders', orderRoutes);

// Payment routes (simulated/mock only)
app.use('/api/payments', paymentRoutes);

app.listen(PORT, async () => {
  console.log(`Server running on http://localhost:${PORT}`);
  try {
    await testConnection();
    console.log(
      `MySQL connected to database "${process.env.DB_NAME || 'jiet_canteen'}"`
    );
    startOrderExpiryJob();
  } catch (error) {
    console.error(
      'MySQL startup check failed (check DB_* values in .env):',
      error.code || error.message
    );
  }
});
