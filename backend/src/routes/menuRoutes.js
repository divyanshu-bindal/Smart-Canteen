const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

// GET /api/menu
// Returns all available menu items along with their category name
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         m.id,
         m.name,
         m.description,
         m.price,
         m.stock_qty,
         c.name AS category,
         m.image_url
       FROM menu_items m
       INNER JOIN categories c ON m.category_id = c.id
       WHERE m.is_available = TRUE
         AND c.is_active = TRUE
       ORDER BY c.display_order ASC, m.name ASC`
    );

    res.json({
      status: 'ok',
      count: rows.length,
      items: rows,
    });
  } catch (error) {
    console.error('Failed to fetch menu items:', error.code || error.message);
    res.status(500).json({
      status: 'error',
      message: 'Failed to load menu items',
    });
  }
});

module.exports = router;
