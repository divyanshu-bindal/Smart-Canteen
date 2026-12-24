const mysql = require('mysql2/promise');

// Enable only for trusted local development without TLS (e.g., caching_sha2_password on 127.0.0.1)
const allowPublicKeyRetrieval =
  String(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || 'false').toLowerCase() ===
  'true';

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'jiet_canteen',
  allowPublicKeyRetrieval,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

async function testConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.query('SELECT 1');
    return true;
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  testConnection,
};
