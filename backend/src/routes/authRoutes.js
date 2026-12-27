const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const {
  getJwtSecret,
  authenticate,
  authorize,
} = require('../middleware/authMiddleware');

const router = express.Router();

const BCRYPT_ROUNDS = 10;
const USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const STAFF_ROLES = ['kitchen', 'pickup', 'admin'];
const PLACEHOLDER_HASH_PREFIX = '!checkout-no-login-';

function signToken(user) {
  const expiresIn = process.env.JWT_EXPIRES_IN || '8h';
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn }
  );
}

function serializeUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    collegeId: row.roll_number,
    role: row.role,
  };
}

// POST /api/auth/register
// Public registration is strictly for STUDENTS only (ignores any supplied role).
router.post('/register', async (req, res) => {
  const fullName =
    typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const collegeId =
    typeof req.body?.collegeId === 'string'
      ? req.body.collegeId.trim().toUpperCase()
      : '';
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
  const password =
    typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 2 || fullName.length > 100) {
    return res.status(400).json({
      status: 'error',
      message: 'Please enter your full name (2 to 100 characters).',
    });
  }

  if (
    collegeId.length < 3 ||
    collegeId.length > 30 ||
    !USERNAME_PATTERN.test(collegeId)
  ) {
    return res.status(400).json({
      status: 'error',
      message:
        'Please enter a valid college ID (3 to 30 letters, numbers, dots, underscores, or hyphens).',
    });
  }

  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({
      status: 'error',
      message: 'Password must be at least 6 characters long.',
    });
  }

  const finalEmail =
    email || `${collegeId.toLowerCase()}@student.jiet.local`;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalEmail)) {
    return res.status(400).json({
      status: 'error',
      message: 'Please enter a valid email address.',
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const [existingRows] = await pool.query(
      `SELECT id, full_name, email, roll_number, role, password_hash, is_active
       FROM users
       WHERE roll_number = ? OR email = ?
       LIMIT 1`,
      [collegeId, finalEmail]
    );

    let userRow;

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      // Allow claiming a legacy guest-checkout student placeholder to preserve order history
      const isLegacyPlaceholder =
        existing.role === 'student' &&
        existing.is_active &&
        typeof existing.password_hash === 'string' &&
        existing.password_hash.startsWith(PLACEHOLDER_HASH_PREFIX) &&
        existing.roll_number === collegeId;

      if (!isLegacyPlaceholder) {
        return res.status(409).json({
          status: 'error',
          message: 'An account with this college ID or email already exists.',
        });
      }

      await pool.query(
        `UPDATE users
         SET full_name = ?, email = ?, password_hash = ?
         WHERE id = ?`,
        [fullName, finalEmail, passwordHash, existing.id]
      );

      const [[updated]] = await pool.query(
        `SELECT id, full_name, email, roll_number, role
         FROM users
         WHERE id = ?`,
        [existing.id]
      );
      userRow = updated;
    } else {
      const [insertResult] = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, roll_number, role, is_active)
         VALUES (?, ?, ?, ?, 'student', TRUE)`,
        [fullName, finalEmail, passwordHash, collegeId]
      );

      const [[created]] = await pool.query(
        `SELECT id, full_name, email, roll_number, role
         FROM users
         WHERE id = ?`,
        [insertResult.insertId]
      );
      userRow = created;
    }

    const token = signToken(userRow);

    return res.status(201).json({
      status: 'ok',
      message: 'Student account created successfully.',
      token,
      user: serializeUser(userRow),
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        status: 'error',
        message: 'An account with this college ID or email already exists.',
      });
    }
    console.error('Registration failed:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create account.',
    });
  }
});

// POST /api/auth/login
// Authenticates by college ID / username (roll_number) OR email + password
router.post('/login', async (req, res) => {
  const identifier =
    typeof req.body?.identifier === 'string'
      ? req.body.identifier.trim()
      : '';
  const password =
    typeof req.body?.password === 'string' ? req.body.password : '';

  if (!identifier || !password) {
    return res.status(400).json({
      status: 'error',
      message: 'Please enter both your college ID / username and password.',
    });
  }

  try {
    const normalizedEmail = identifier.toLowerCase();
    const normalizedRoll = identifier.toUpperCase();

    const [rows] = await pool.query(
      `SELECT id, full_name, email, roll_number, role, password_hash, is_active
       FROM users
       WHERE roll_number = ? OR email = ?
       LIMIT 1`,
      [normalizedRoll, normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid college ID / username or password.',
      });
    }

    const user = rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        status: 'error',
        message: 'This account is inactive. Please contact the administrator.',
      });
    }

    // Legacy placeholder student rows have no real password set yet
    if (
      typeof user.password_hash !== 'string' ||
      user.password_hash.startsWith(PLACEHOLDER_HASH_PREFIX)
    ) {
      return res.status(401).json({
        status: 'error',
        message:
          'No password is set for this college ID yet. Please register as a student to set one.',
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid college ID / username or password.',
      });
    }

    const token = signToken(user);

    return res.json({
      status: 'ok',
      message: 'Login successful.',
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error('Login failed:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to log in.',
    });
  }
});

// GET /api/auth/me
// Returns the currently authenticated user profile
router.get('/me', authenticate, (req, res) => {
  return res.json({
    status: 'ok',
    user: req.user,
  });
});

// POST /api/auth/staff
// Admin-only endpoint to create kitchen, pickup, or admin accounts (no public signup)
router.post('/staff', authenticate, authorize('admin'), async (req, res) => {
  const fullName =
    typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const username =
    typeof req.body?.username === 'string'
      ? req.body.username.trim().toUpperCase()
      : '';
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
  const password =
    typeof req.body?.password === 'string' ? req.body.password : '';
  const role =
    typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';

  if (fullName.length < 2 || fullName.length > 100) {
    return res.status(400).json({
      status: 'error',
      message: 'Please enter a valid full name (2 to 100 characters).',
    });
  }

  if (
    username.length < 3 ||
    username.length > 30 ||
    !USERNAME_PATTERN.test(username)
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'Please enter a valid username (3 to 30 letters, numbers, dots, underscores, or hyphens).',
    });
  }

  if (!STAFF_ROLES.includes(role)) {
    return res.status(400).json({
      status: 'error',
      message: 'Role must be "kitchen", "pickup", or "admin".',
    });
  }

  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({
      status: 'error',
      message: 'Staff password must be at least 8 characters long.',
    });
  }

  const finalEmail = email || `${username.toLowerCase()}@staff.jiet.local`;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalEmail)) {
    return res.status(400).json({
      status: 'error',
      message: 'Please enter a valid email address.',
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const [insertResult] = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, roll_number, role, is_active)
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      [fullName, finalEmail, passwordHash, username, role]
    );

    const [[created]] = await pool.query(
      `SELECT id, full_name, email, roll_number, role
       FROM users
       WHERE id = ?`,
      [insertResult.insertId]
    );

    return res.status(201).json({
      status: 'ok',
      message: `${role} account created successfully.`,
      user: serializeUser(created),
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        status: 'error',
        message: 'A user with this username or email already exists.',
      });
    }
    console.error('Staff creation failed:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create staff account.',
    });
  }
});

// GET /api/auth/users
// Admin-only endpoint to list all accounts (never returns password_hash)
router.get('/users', authenticate, authorize('admin'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, full_name, email, roll_number, role, is_active, created_at
       FROM users
       ORDER BY role ASC, created_at DESC`
    );

    return res.json({
      status: 'ok',
      count: rows.length,
      users: rows.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        collegeId: row.roll_number,
        role: row.role,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error('Failed to list users:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load users.',
    });
  }
});

// PATCH /api/auth/users/:id/status
// Admin-only endpoint to activate or deactivate a user account
router.patch(
  '/users/:id/status',
  authenticate,
  authorize('admin'),
  async (req, res) => {
    const userId = Number(req.params.id);
    const isActive = req.body?.isActive;

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid user ID.',
      });
    }

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        status: 'error',
        message: 'isActive must be a boolean value.',
      });
    }

    if (userId === req.user.id && !isActive) {
      return res.status(409).json({
        status: 'error',
        code: 'CANNOT_DEACTIVATE_SELF',
        message: 'You cannot deactivate your own admin account while signed in.',
      });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [rows] = await connection.query(
        `SELECT id, full_name, email, roll_number, role, is_active, created_at
         FROM users
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [userId]
      );

      if (rows.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          status: 'error',
          message: `User #${userId} was not found.`,
        });
      }

      const target = rows[0];

      // Prevent deactivating the last active admin account
      if (target.role === 'admin' && Boolean(target.is_active) && !isActive) {
        const [[activeAdminCount]] = await connection.query(
          `SELECT COUNT(*) AS cnt
           FROM users
           WHERE role = 'admin' AND is_active = TRUE`
        );
        if (activeAdminCount.cnt <= 1) {
          await connection.rollback();
          return res.status(409).json({
            status: 'error',
            code: 'LAST_ACTIVE_ADMIN',
            message: 'Cannot deactivate the last active admin account.',
          });
        }
      }

      await connection.query(
        'UPDATE users SET is_active = ? WHERE id = ?',
        [isActive, userId]
      );

      await connection.commit();

      return res.json({
        status: 'ok',
        message: isActive
          ? `Account "${target.roll_number || target.email}" activated.`
          : `Account "${target.roll_number || target.email}" deactivated.`,
        user: {
          id: target.id,
          fullName: target.full_name,
          email: target.email,
          collegeId: target.roll_number,
          role: target.role,
          isActive,
          createdAt: target.created_at,
        },
      });
    } catch (error) {
      try {
        await connection.rollback();
      } catch {
        // Ignore rollback error
      }
      console.error('Failed to update user status:', error.code || error.message);
      return res.status(500).json({
        status: 'error',
        message: 'Failed to update user account status.',
      });
    } finally {
      connection.release();
    }
  }
);

module.exports = router;
