const express = require('express');
const router = express.Router();
const notificationsController = require('../controllers/notifications.controller');
const auth = require('../middleware/auth');
const roleGuard = require('../middleware/roleGuard');

// Notifications
router.get('/', auth, (req, res) => notificationsController.getMyNotifications(req, res));

// Explicit route ordering conflict fix: /read-all before /:id/read
router.patch('/read-all', auth, (req, res) => notificationsController.markAllAsRead(req, res));
router.patch('/:id/read', auth, (req, res) => notificationsController.markAsRead(req, res));

module.exports = router;
