const pool = require('../db');

class DashboardController {
  
  async getAdminDashboard(req, res) {
    try {
      const [
        complaintsRes,
        eventsRes,
        fypRes,
        studentsRes,
        recentActivityRes,
        heatmapRes,
        escalationRes,
        upcomingEventsRes
      ] = await Promise.all([
        // Complaints stats
        pool.query(`
          SELECT 
            COUNT(*) as total,
            COUNT(*) FILTER (WHERE status = 'Pending') as pending,
            COUNT(*) FILTER (WHERE status = 'In Progress') as in_progress,
            COUNT(*) FILTER (WHERE status = 'Escalated') as escalated,
            COUNT(*) FILTER (WHERE status = 'Resolved') as resolved
          FROM complaints
        `),
        
        // Events stats
        pool.query(`
          SELECT 
            COUNT(*) as total,
            COUNT(*) FILTER (WHERE status = 'Active') as active,
            COUNT(*) FILTER (WHERE available_seats <= 0 AND status = 'Active') as full_events,
            (SELECT COUNT(*) FROM event_registrations) as total_registrations
          FROM events
        `),
        
        // FYP stats
        pool.query(`
          SELECT 
            COUNT(*) as total_groups,
            COUNT(*) FILTER (WHERE status = 'Pending') as pending_review,
            COUNT(*) FILTER (WHERE status = 'Approved') as approved,
            COUNT(*) FILTER (WHERE status = 'In Progress') as in_progress
          FROM fyp_groups
        `),

        // Total Students
        pool.query(`SELECT COUNT(*) as total FROM users WHERE role = 'student'`),

        // Recent Activity (last 10 audit_log)
        pool.query(`
          SELECT al.action, al.created_at, u.full_name, u.role
          FROM audit_logs al
          LEFT JOIN users u ON al.user_id = u.id
          ORDER BY al.created_at DESC
          LIMIT 10
        `),

        // Priority Heatmap
        pool.query(`
          SELECT priority, COUNT(*) as count 
          FROM complaints 
          GROUP BY priority
        `),

        // Escalation Alerts (escalated in last 24h)
        pool.query(`
          SELECT id, title, created_at, status 
          FROM complaints 
          WHERE status = 'Escalated' AND updated_at >= NOW() - INTERVAL '24 hours'
        `),

        // Upcoming Events (next 3)
        pool.query(`
          SELECT id, title, event_date, available_seats, total_seats, location
          FROM events 
          WHERE event_date >= NOW() AND status = 'Active'
          ORDER BY event_date ASC
          LIMIT 3
        `)
      ]);

      // Process heatmap
      const heatmap = { Critical: 0, High: 0, Medium: 0, Low: 0 };
      heatmapRes.rows.forEach(row => {
        heatmap[row.priority] = parseInt(row.count);
      });

      return res.json({
        success: true,
        data: {
          complaints: {
            total: parseInt(complaintsRes.rows[0].total),
            pending: parseInt(complaintsRes.rows[0].pending),
            in_progress: parseInt(complaintsRes.rows[0].in_progress),
            escalated: parseInt(complaintsRes.rows[0].escalated),
            resolved: parseInt(complaintsRes.rows[0].resolved)
          },
          events: {
            total: parseInt(eventsRes.rows[0].total),
            active: parseInt(eventsRes.rows[0].active),
            full_events: parseInt(eventsRes.rows[0].full_events),
            total_registrations: parseInt(eventsRes.rows[0].total_registrations)
          },
          fyp: {
            total_groups: parseInt(fypRes.rows[0].total_groups),
            pending_review: parseInt(fypRes.rows[0].pending_review),
            approved: parseInt(fypRes.rows[0].approved),
            in_progress: parseInt(fypRes.rows[0].in_progress)
          },
          students: { total: parseInt(studentsRes.rows[0].total) },
          recentActivity: recentActivityRes.rows,
          priorityHeatmap: heatmap,
          escalationAlerts: escalationRes.rows,
          upcomingEvents: upcomingEventsRes.rows
        }
      });
    } catch (err) {
      console.error('Admin Dashboard Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load dashboard data.' });
    }
  }

  async getStudentDashboard(req, res) {
    try {
      const userId = req.user.id;

      const [
        complaintsRes,
        eventsRes,
        fypRes,
        notifRes,
        announcementsRes
      ] = await Promise.all([
        pool.query(`
          SELECT 
            COUNT(*) FILTER (WHERE status != 'Resolved') as active,
            COUNT(*) FILTER (WHERE status = 'Resolved') as resolved,
            COUNT(*) FILTER (WHERE status = 'Escalated') as escalated
          FROM complaints
          WHERE student_id = $1
        `, [userId]),

        pool.query(`
          SELECT 
            COUNT(*) as registered,
            (SELECT COUNT(*) FROM events WHERE event_date >= NOW() AND status = 'Active') as upcoming
          FROM event_registrations
          WHERE student_id = $1
        `, [userId]),

        pool.query(`
          SELECT fg.project_title, fg.status, 
                 (SELECT title FROM fyp_milestones fm WHERE fm.group_id = fg.id AND fm.status = 'Pending' ORDER BY due_date ASC LIMIT 1) as next_milestone
          FROM fyp_groups fg
          JOIN fyp_members mem ON fg.id = mem.group_id
          WHERE mem.student_id = $1
          LIMIT 1
        `, [userId]),

        pool.query(`SELECT COUNT(*) as unread_notifications FROM notifications WHERE user_id = $1 AND is_read = false`, [userId]),

        pool.query(`
          SELECT a.title, a.content, a.created_at, u.full_name as author_name 
          FROM announcements a
          LEFT JOIN users u ON a.created_by = u.id
          WHERE a.target_role IN ('all', 'student')
          ORDER BY a.created_at DESC LIMIT 3
        `)
      ]);

      return res.json({
        success: true,
        data: {
          myComplaints: {
            active: parseInt(complaintsRes.rows[0]?.active || 0),
            resolved: parseInt(complaintsRes.rows[0]?.resolved || 0),
            escalated: parseInt(complaintsRes.rows[0]?.escalated || 0)
          },
          myEvents: {
            registered: parseInt(eventsRes.rows[0]?.registered || 0),
            upcoming: parseInt(eventsRes.rows[0]?.upcoming || 0)
          },
          myFyp: fypRes.rows[0] || null,
          unreadNotifications: parseInt(notifRes.rows[0]?.unread_notifications || 0),
          recentAnnouncements: announcementsRes.rows
        }
      });
    } catch (err) {
      console.error('Student Dashboard Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load dashboard data.' });
    }
  }

  async getAuditLogs(req, res) {
    try {
      const result = await pool.query(`
        SELECT al.id, al.action, al.entity_type, al.created_at, u.full_name as user_name, u.role
        FROM audit_logs al
        LEFT JOIN users u ON al.user_id = u.id
        ORDER BY al.created_at DESC
      `);
      return res.json({ success: true, data: result.rows });
    } catch (err) {
      console.error('Audit Log Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load audit logs.' });
    }
  }
}

module.exports = new DashboardController();
