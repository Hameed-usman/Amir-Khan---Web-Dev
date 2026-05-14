/**
 * Auth Service — Business logic for registration and login.
 */

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const SALT_ROUNDS = 10;

class AuthService {
  /**
   * Register a new user (role defaults to 'student').
   */
  async register({ full_name, email, password, role, student_id }) {
    // Check if user already exists
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      throw { status: 409, message: 'Email already registered.' };
    }

    // Hash password
    const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

    // Insert user
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, student_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, role, student_id, created_at`,
      [full_name, email, password_hash, role || 'student', student_id || null]
    );

    const user = result.rows[0];

    // Log audit
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [user.id, 'USER_REGISTERED', 'users', user.id]
    );

    // Create welcome notification
    await pool.query(
      `INSERT INTO notifications (user_id, message)
       VALUES ($1, $2)`,
      [user.id, `Welcome to CUSIT Smart Campus Portal, ${user.full_name}!`]
    );

    return user;
  }

  /**
   * Login with email + password, returns JWT token + user info.
   */
  async login({ email, password }) {
    // Find user
    const result = await pool.query(
      'SELECT id, full_name, email, password_hash, role, student_id FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      throw { status: 401, message: 'Invalid email or password.' };
    }

    const user = result.rows[0];

    // Compare password
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      throw { status: 401, message: 'Invalid email or password.' };
    }

    // Generate JWT
    const payload = {
      id: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '24h' });

    // Log audit
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [user.id, 'USER_LOGIN', 'users', user.id]
    );

    return {
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        student_id: user.student_id,
      },
    };
  }
}

module.exports = new AuthService();
