/**
 * Secure CLI script to create the initial admin account.
 * No passwords are hardcoded or printed.
 *
 * Usage (PowerShell 5.1):
 *   $env:ADMIN_USERNAME="ADMIN01"
 *   $env:ADMIN_NAME="Canteen Admin"
 *   $env:ADMIN_EMAIL="admin@jiet.local"
 *   $env:ADMIN_PASSWORD="StrongPasswordHere"
 *   node src/db/createAdmin.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

async function main() {
  const fullName = (process.env.ADMIN_NAME || '').trim();
  const username = (process.env.ADMIN_USERNAME || '').trim().toUpperCase();
  const email = (
    process.env.ADMIN_EMAIL ||
    (username ? `${username.toLowerCase()}@staff.jiet.local` : '')
  )
    .trim()
    .toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (fullName.length < 2 || username.length < 3 || password.length < 8) {
    console.error(
      'Required env vars: ADMIN_NAME (2+ chars), ADMIN_USERNAME (3+ chars), ADMIN_PASSWORD (8+ chars). Optional: ADMIN_EMAIL.'
    );
    process.exitCode = 1;
    return;
  }

  try {
    const [existing] = await pool.query(
      `SELECT id, role, roll_number, email
       FROM users
       WHERE roll_number = ? OR email = ?
       LIMIT 1`,
      [username, email]
    );

    if (existing.length > 0) {
      console.error(
        `Account already exists (id=${existing[0].id}, role=${existing[0].role}). No changes made.`
      );
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, roll_number, role, is_active)
       VALUES (?, ?, ?, ?, 'admin', TRUE)`,
      [fullName, email, passwordHash, username]
    );

    console.log(
      `Initial admin account created successfully (id=${result.insertId}, username=${username}, email=${email}).`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Failed to create admin account:', err.code || err.message);
  process.exit(1);
});
