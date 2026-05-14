const notificationsService = require('../services/notifications.service');

class NotificationsController {
  async getMyNotifications(req, res) {
    try {
      const notifs = await notificationsService.getMyNotifications(req.user.id);
      res.json({ success: true, data: notifs });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async markAllAsRead(req, res) {
    try {
      const result = await notificationsService.markAllAsRead(req.user.id);
      res.json({ success: true, message: result.message });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async markAsRead(req, res) {
    try {
      const notif = await notificationsService.markAsRead(req.params.id, req.user.id);
      res.json({ success: true, data: notif });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async createAnnouncement(req, res) {
    try {
      const { title, content, target_role } = req.body;
      const ann = await notificationsService.createAnnouncement(title, content, target_role, req.user.id);
      res.status(201).json({ success: true, message: 'Announcement created', data: ann });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async getAnnouncements(req, res) {
    try {
      const anns = await notificationsService.getAnnouncements(req.user.role);
      res.json({ success: true, data: anns });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }
}

module.exports = new NotificationsController();
