/**
 * Secure CLI script to reset an existing admin account's password.
 * Never prints or logs the password or password hash.
 *
 * Usage (PowerShell 5.1):
 *   $env:ADMIN_USERNAME="ADMIN01"
 *   $env:ADMIN_PASSWORD="NewStrongPasswordHere"
 *   node src/db/resetAdminPassword.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

async function main() {
  const username = (process.env.ADMIN_USERNAME || '').trim().toUpperCase();
  const newPassword = process.env.ADMIN_PASSWORD || '';

  if (username.length < 3 || newPassword.length < 8) {
    console.error(
      'Required env vars: ADMIN_USERNAME (3+ chars), ADMIN_PASSWORD (8+ chars).'
    );
    process.exitCode = 1;
    return;
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, roll_number, role
       FROM users
       WHERE roll_number = ?
       LIMIT 1`,
      [username]
    );

    if (rows.length === 0) {
      console.error(`Admin account "${username}" was not found. No changes made.`);
      process.exitCode = 1;
      return;
    }

    const user = rows[0];
    if (user.role !== 'admin') {
      console.error(
        `Account "${username}" is not an admin account (role=${user.role}). No changes made.`
      );
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const [result] = await pool.query(
      `UPDATE users
       SET password_hash = ?
       WHERE id = ? AND role = 'admin'`,
      [passwordHash, user.id]
    );

    if (result.affectedRows !== 1) {
      console.error('Failed to update admin password. No changes confirmed.');
      process.exitCode = 1;
      return;
    }

    console.log(
      `Admin password updated successfully for "${username}" (id=${user.id}).`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Failed to reset admin password:', err.code || err.message);
  process.exit(1);
});
