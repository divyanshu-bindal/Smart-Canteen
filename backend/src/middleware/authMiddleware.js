const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET is missing or too short in environment variables.');
  }
  return secret;
}

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'error',
      code: 'AUTH_REQUIRED',
      message: 'Authentication required. Please log in.',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      status: 'error',
      code: 'AUTH_REQUIRED',
      message: 'Authentication token is missing.',
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (error) {
    if (error.message && error.message.includes('JWT_SECRET')) {
      console.error('Auth configuration error:', error.message);
      return res.status(500).json({
        status: 'error',
        message: 'Server authentication is not configured properly.',
      });
    }
    return res.status(401).json({
      status: 'error',
      code: 'INVALID_TOKEN',
      message: 'Invalid or expired session. Please log in again.',
    });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, full_name, email, roll_number, role, is_active
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [decoded.sub]
    );

    if (rows.length === 0 || !rows[0].is_active) {
      return res.status(401).json({
        status: 'error',
        code: 'INVALID_SESSION',
        message: 'Account not found or inactive. Please log in again.',
      });
    }

    const user = rows[0];
    req.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      collegeId: user.roll_number,
      role: user.role,
    };

    return next();
  } catch (error) {
    console.error('Auth lookup failed:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to verify authentication.',
    });
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        code: 'AUTH_REQUIRED',
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action.',
      });
    }

    return next();
  };
}

module.exports = {
  getJwtSecret,
  authenticate,
  authorize,
};
