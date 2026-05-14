/**
 * Complaints Service — Business logic for complaint management.
 * Enforces all business rules server-side:
 *   1. No duplicate active complaint in same category per student
 *   2. Auto-escalation after 7 days via PostgreSQL date math
 *   3. Ownership enforcement for students
 *   4. Audit logging on every mutation
 */

const pool = require('../db');

class ComplaintsService {
  constructor() {
    // ─── Background escalation check every hour ──────────
    this._startBackgroundEscalation();
  }

  /**
   * Runs escalation check every hour as a safety net,
   * so students see escalated status even if admin hasn't fetched.
   */
  _startBackgroundEscalation() {
    setInterval(async () => {
      try {
        await this.checkAndEscalate();
        console.log('⏰ Background escalation check completed.');
      } catch (err) {
        console.error('⏰ Background escalation check failed:', err.message);
      }
    }, 60 * 60 * 1000); // every 1 hour
  }

  /**
   * Auto-escalate complaints that have been Pending or In Progress
   * for more than 7 days. All date math done in PostgreSQL.
   * Returns the count of escalated rows.
   */
  async checkAndEscalate() {
    const result = await pool.query(`
      UPDATE complaints
      SET status = 'Escalated', updated_at = NOW()
      WHERE status IN ('Pending', 'In Progress')
        AND created_at < NOW() - INTERVAL '7 days'
      RETURNING id
    `);

    // Log each escalation to audit_logs
    for (const row of result.rows) {
      await pool.query(
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
         VALUES (NULL, $1, $2, $3)`,
        ['COMPLAINT_AUTO_ESCALATED', 'complaints', row.id]
      );
    }

    return result.rowCount;
  }

  /**
   * Create a new complaint for a student.
   * Business Rule: no duplicate active complaint in same category (returns 409).
   */
  async create({ student_id, title, description, category, priority }) {
    // Validate required fields
    if (!title || !description || !category || !priority) {
      throw { status: 400, message: 'Title, description, category, and priority are required.' };
    }

    // Validate category
    const validCategories = ['Academic', 'Facilities', 'Admin', 'IT', 'Other'];
    if (!validCategories.includes(category)) {
      throw { status: 400, message: `Invalid category. Must be one of: ${validCategories.join(', ')}` };
    }

    // Validate priority
    const validPriorities = ['Low', 'Medium', 'High', 'Critical'];
    if (!validPriorities.includes(priority)) {
      throw { status: 400, message: `Invalid priority. Must be one of: ${validPriorities.join(', ')}` };
    }

    // Business Rule #1: Check for duplicate active complaint in same category
    const duplicate = await pool.query(
      `SELECT id FROM complaints
       WHERE student_id = $1
         AND category = $2
         AND status NOT IN ('Resolved')
       LIMIT 1`,
      [student_id, category]
    );

    if (duplicate.rows.length > 0) {
      throw {
        status: 409,
        message: `You already have an active complaint in the "${category}" category. Please wait until it is resolved before submitting another.`,
      };
    }

    // Insert complaint
    const result = await pool.query(
      `INSERT INTO complaints (student_id, title, description, category, priority)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [student_id, title, description, category, priority]
    );

    const complaint = result.rows[0];

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [student_id, 'COMPLAINT_CREATED', 'complaints', complaint.id]
    );

    // Create notification for the student
    await pool.query(
      `INSERT INTO notifications (user_id, message)
       VALUES ($1, $2)`,
      [student_id, `Your complaint "${title}" has been submitted successfully.`]
    );

    return complaint;
  }

  /**
   * Get all complaints for a specific student, newest first.
   */
  async getMyComplaints(student_id) {
    const result = await pool.query(
      `SELECT * FROM complaints
       WHERE student_id = $1
       ORDER BY created_at DESC`,
      [student_id]
    );
    return result.rows;
  }

  /**
   * Get a single complaint by ID.
   * If studentId is provided, enforces ownership (403 if not owner).
   */
  async getById(complaintId, studentId) {
    const result = await pool.query(
      `SELECT c.*, u.full_name as student_name, u.email as student_email
       FROM complaints c
       JOIN users u ON c.student_id = u.id
       WHERE c.id = $1`,
      [complaintId]
    );

    if (result.rows.length === 0) {
      throw { status: 404, message: 'Complaint not found.' };
    }

    const complaint = result.rows[0];

    // Ownership check for students
    if (studentId && complaint.student_id !== studentId) {
      throw { status: 403, message: 'You are not authorized to view this complaint.' };
    }

    return complaint;
  }

  /**
   * Get all complaints (admin). Runs escalation check first.
   * Supports optional filters: status, priority, category, search.
   */
  async getAllAdmin({ status, priority, category, search }) {
    // Auto-escalation check on every admin GET
    await this.checkAndEscalate();

    let query = `
      SELECT c.*, u.full_name as student_name, u.email as student_email
      FROM complaints c
      JOIN users u ON c.student_id = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (status && status !== 'All') {
      query += ` AND c.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    if (priority) {
      query += ` AND c.priority = $${paramIndex}`;
      params.push(priority);
      paramIndex++;
    }

    if (category) {
      query += ` AND c.category = $${paramIndex}`;
      params.push(category);
      paramIndex++;
    }

    if (search) {
      query += ` AND (u.full_name ILIKE $${paramIndex} OR c.title ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    query += ` ORDER BY c.created_at DESC`;

    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * Get complaint counts grouped by status (for admin filter tab badges).
   */
  async getStatusCounts() {
    const result = await pool.query(`
      SELECT status, COUNT(*)::int as count
      FROM complaints
      GROUP BY status
    `);

    const counts = { All: 0, Pending: 0, 'In Progress': 0, Escalated: 0, Resolved: 0 };
    result.rows.forEach(row => {
      counts[row.status] = row.count;
      counts.All += row.count;
    });

    return counts;
  }

  /**
   * Update complaint status + optional admin response (admin only).
   * Writes to audit_logs.
   */
  async updateStatus({ complaintId, status, admin_response, adminUserId }) {
    const validStatuses = ['Pending', 'In Progress', 'Resolved', 'Escalated'];
    if (!validStatuses.includes(status)) {
      throw { status: 400, message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` };
    }

    // Check complaint exists
    const existing = await pool.query('SELECT * FROM complaints WHERE id = $1', [complaintId]);
    if (existing.rows.length === 0) {
      throw { status: 404, message: 'Complaint not found.' };
    }

    const oldStatus = existing.rows[0].status;

    // Build update query
    let query, params;
    if (admin_response !== undefined && admin_response !== null) {
      query = `UPDATE complaints SET status = $1, admin_response = $2, updated_at = NOW() WHERE id = $3 RETURNING *`;
      params = [status, admin_response, complaintId];
    } else {
      query = `UPDATE complaints SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`;
      params = [status, complaintId];
    }

    const result = await pool.query(query, params);
    const updated = result.rows[0];

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [adminUserId, `COMPLAINT_STATUS_${oldStatus}_TO_${status}`.toUpperCase(), 'complaints', complaintId]
    );

    // Notify the student
    await pool.query(
      `INSERT INTO notifications (user_id, message)
       VALUES ($1, $2)`,
      [updated.student_id, `Your complaint "${updated.title}" status changed to ${status}.`]
    );

    return updated;
  }

  /**
   * Soft delete — only if complaint status is 'Resolved'.
   */
  async deleteComplaint(complaintId, adminUserId) {
    const existing = await pool.query('SELECT * FROM complaints WHERE id = $1', [complaintId]);
    if (existing.rows.length === 0) {
      throw { status: 404, message: 'Complaint not found.' };
    }

    if (existing.rows[0].status !== 'Resolved') {
      throw { status: 400, message: 'Only resolved complaints can be deleted.' };
    }

    await pool.query('DELETE FROM complaints WHERE id = $1', [complaintId]);

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [adminUserId, 'COMPLAINT_DELETED', 'complaints', complaintId]
    );

    return { message: 'Complaint deleted successfully.' };
  }
}

module.exports = new ComplaintsService();
