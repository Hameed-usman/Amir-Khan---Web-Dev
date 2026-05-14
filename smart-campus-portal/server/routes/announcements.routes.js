const express = require('express');
const router = express.Router();
const notificationsController = require('../controllers/notifications.controller');
const auth = require('../middleware/auth');
const roleGuard = require('../middleware/roleGuard');

// Announcements API
router.get('/', auth, (req, res) => notificationsController.getAnnouncements(req, res));
router.post('/', auth, roleGuard('admin'), (req, res) => notificationsController.createAnnouncement(req, res));

module.exports = router;
