/**
 * Auth Controller — Handles HTTP requests for auth routes.
 */

const authService = require('../services/auth.service');

class AuthController {
  /**
   * POST /api/auth/register
   */
  async register(req, res) {
    try {
      const { full_name, email, password, role, student_id } = req.body;

      // Validation
      if (!full_name || !email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Full name, email, and password are required.',
        });
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters.',
        });
      }

      const user = await authService.register({ full_name, email, password, role, student_id });

      return res.status(201).json({
        success: true,
        message: 'Registration successful.',
        data: user,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({
        success: false,
        message: err.message || 'Registration failed.',
      });
    }
  }

  /**
   * POST /api/auth/login
   */
  async login(req, res) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Email and password are required.',
        });
      }

      const result = await authService.login({ email, password });

      return res.status(200).json({
        success: true,
        message: 'Login successful.',
        data: result,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({
        success: false,
        message: err.message || 'Login failed.',
      });
    }
  }

  /**
   * GET /api/auth/me — returns current user from JWT
   */
  async me(req, res) {
    return res.status(200).json({
      success: true,
      data: req.user,
    });
  }
}

module.exports = new AuthController();
