const pool = require('../db');

class NotificationsService {
  async getMyNotifications(userId) {
    const result = await pool.query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY is_read ASC, created_at DESC`,
      [userId]
    );
    return result.rows;
  }

  async markAsRead(notificationId, userId) {
    const result = await pool.query(
      `UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING *`,
      [notificationId, userId]
    );
    if (result.rows.length === 0) {
      throw { status: 404, message: 'Notification not found' };
    }
    return result.rows[0];
  }

  async markAllAsRead(userId) {
    await pool.query(
      `UPDATE notifications SET is_read = true WHERE user_id = $1`,
      [userId]
    );
    return { message: 'All notifications marked as read' };
  }

  async createAnnouncement(title, content, targetRole, adminId) {
    if (!title || !content) {
      throw { status: 400, message: 'Title and content are required' };
    }
    const role = targetRole || 'all';

    // Transaction for creating announcement and bulk inserting notifications
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const annRes = await client.query(
        `INSERT INTO announcements (title, content, target_role, created_by) VALUES ($1, $2, $3, $4) RETURNING *`,
        [title, content, role, adminId]
      );
      const announcement = annRes.rows[0];

      // Exact query requested for bulk insert
      const notificationMessage = `📢 Announcement: ${title}`;
      let insertQuery = '';
      if (role === 'all') {
        insertQuery = `INSERT INTO notifications (user_id, message) SELECT id, $1 FROM users WHERE role IN ('admin','student')`;
      } else {
        insertQuery = `INSERT INTO notifications (user_id, message) SELECT id, $1 FROM users WHERE role = '${role}'`;
      }
      
      await client.query(insertQuery, [notificationMessage]);

      await client.query('COMMIT');
      return announcement;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getAnnouncements(userRole) {
    let query = '';
    if (userRole === 'admin') {
      // Admins see all announcements
      query = `SELECT a.*, u.full_name as author_name FROM announcements a LEFT JOIN users u ON a.created_by = u.id ORDER BY a.created_at DESC`;
    } else {
      // Students see 'all' or 'student' announcements
      query = `SELECT a.*, u.full_name as author_name FROM announcements a LEFT JOIN users u ON a.created_by = u.id WHERE a.target_role IN ('all', 'student') ORDER BY a.created_at DESC`;
    }
    const result = await pool.query(query);
    return result.rows;
  }
}

module.exports = new NotificationsService();
