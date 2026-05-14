/**
 * Auth Routes — /api/auth
 */

const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const authMiddleware = require('../middleware/auth');

// Public routes
router.post('/register', (req, res) => authController.register(req, res));
router.post('/login',    (req, res) => authController.login(req, res));

// Protected route
router.get('/me', authMiddleware, (req, res) => authController.me(req, res));

module.exports = router;
