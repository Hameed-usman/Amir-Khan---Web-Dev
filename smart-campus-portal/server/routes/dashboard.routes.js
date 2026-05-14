const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const authMiddleware = require('../middleware/auth');
const roleGuard = require('../middleware/roleGuard');

// Admin endpoints
router.get('/admin', authMiddleware, roleGuard('admin'), (req, res) => dashboardController.getAdminDashboard(req, res));
router.get('/admin/audit', authMiddleware, roleGuard('admin'), (req, res) => dashboardController.getAuditLogs(req, res));

// Student endpoints
router.get('/student', authMiddleware, roleGuard('student'), (req, res) => dashboardController.getStudentDashboard(req, res));

module.exports = router;
