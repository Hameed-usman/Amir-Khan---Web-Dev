const pool = require('../db');

class FypService {

  // ─── ADMIN ────────────────────────────────────────────────────────
  async getAllGroups() {
    const result = await pool.query(`
      SELECT fg.*, 
        u1.full_name as created_by_name,
        u2.full_name as supervisor_name,
        (SELECT COUNT(*)::int FROM fyp_members WHERE group_id = fg.id) as member_count
      FROM fyp_groups fg
      LEFT JOIN users u1 ON fg.created_by = u1.id
      LEFT JOIN users u2 ON fg.supervisor_id = u2.id
      ORDER BY fg.created_at DESC
    `);
    return result.rows;
  }

  async getGroupDetails(groupId) {
    const groupRes = await pool.query(`
      SELECT fg.*, u1.full_name as created_by_name, u2.full_name as supervisor_name
      FROM fyp_groups fg
      LEFT JOIN users u1 ON fg.created_by = u1.id
      LEFT JOIN users u2 ON fg.supervisor_id = u2.id
      WHERE fg.id = $1
    `, [groupId]);

    if (groupRes.rows.length === 0) throw { status: 404, message: 'Group not found' };
    const group = groupRes.rows[0];

    const membersRes = await pool.query(`
      SELECT fm.id as member_record_id, fm.student_id, fm.role, u.full_name, u.email, u.student_id as roll_number
      FROM fyp_members fm
      JOIN users u ON fm.student_id = u.id
      WHERE fm.group_id = $1
    `, [groupId]);
    group.members = membersRes.rows;

    const milestonesRes = await pool.query(`
      SELECT * FROM fyp_milestones WHERE group_id = $1 ORDER BY created_at ASC
    `, [groupId]);
    group.milestones = milestonesRes.rows;

    return group;
  }

  async updateGroupStatus(groupId, status, adminId) {
    const validStatuses = ['Pending', 'Approved', 'Rejected', 'In Progress', 'Completed'];
    if (!validStatuses.includes(status)) throw { status: 400, message: 'Invalid status' };

    const result = await pool.query(
      `UPDATE fyp_groups SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, groupId]
    );

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES ($1, $2, $3, $4)`,
      [adminId, `FYP_GROUP_STATUS_UPDATED_TO_${status.toUpperCase().replace(' ','_')}`, 'fyp_groups', groupId]
    );

    return result.rows[0];
  }

  async assignSupervisor(groupId, supervisorId, adminId) {
    // Admin must approve/reject a group before supervisor assignment
    const groupRes = await pool.query(`SELECT status FROM fyp_groups WHERE id = $1`, [groupId]);
    if (groupRes.rows.length === 0) throw { status: 404, message: 'Group not found' };
    
    if (groupRes.rows[0].status === 'Pending') {
      throw { status: 400, message: 'Group must be approved before assigning a supervisor.' };
    }

    const result = await pool.query(
      `UPDATE fyp_groups SET supervisor_id = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [supervisorId, groupId]
    );

    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES ($1, $2, $3, $4)`,
      [adminId, 'FYP_SUPERVISOR_ASSIGNED', 'fyp_groups', groupId]
    );

    return result.rows[0];
  }

  async getSupervisors() {
    const result = await pool.query(`SELECT id, full_name, email FROM users WHERE role = 'admin'`);
    return result.rows;
  }

  async reviewMilestone(milestoneId, status, adminId) {
    const validStatuses = ['Approved', 'Rejected'];
    if (!validStatuses.includes(status)) throw { status: 400, message: 'Invalid status' };

    const result = await pool.query(
      `UPDATE fyp_milestones SET status = $1 WHERE id = $2 RETURNING *`,
      [status, milestoneId]
    );
    if (result.rows.length === 0) throw { status: 404, message: 'Milestone not found' };

    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES ($1, $2, $3, $4)`,
      [adminId, `FYP_MILESTONE_${status.toUpperCase()}`, 'fyp_milestones', milestoneId]
    );

    return result.rows[0];
  }

  // ─── STUDENT ──────────────────────────────────────────────────────
  async createGroup(title, description, studentId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Check if student already in a group
      const checkRes = await client.query(`SELECT id FROM fyp_members WHERE student_id = $1`, [studentId]);
      if (checkRes.rows.length > 0) {
        throw { status: 409, message: 'You are already in an FYP group.' };
      }

      const groupRes = await client.query(
        `INSERT INTO fyp_groups (project_title, description, created_by) VALUES ($1, $2, $3) RETURNING *`,
        [title, description, studentId]
      );
      const group = groupRes.rows[0];

      await client.query(
        `INSERT INTO fyp_members (group_id, student_id, role) VALUES ($1, $2, 'Leader')`,
        [group.id, studentId]
      );

      await client.query('COMMIT');

      await pool.query(
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES ($1, $2, $3, $4)`,
        [studentId, 'FYP_GROUP_CREATED', 'fyp_groups', group.id]
      );

      return group;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getMyGroup(studentId) {
    const memberRes = await pool.query(`SELECT group_id FROM fyp_members WHERE student_id = $1`, [studentId]);
    if (memberRes.rows.length === 0) return null; // No group yet

    return this.getGroupDetails(memberRes.rows[0].group_id);
  }

  async addMemberByEmail(groupId, email, requesterId) {
    // Check if requester is group leader
    const reqRes = await pool.query(`SELECT role FROM fyp_members WHERE group_id = $1 AND student_id = $2`, [groupId, requesterId]);
    if (reqRes.rows.length === 0 || reqRes.rows[0].role !== 'Leader') {
      throw { status: 403, message: 'Only the group leader can add members.' };
    }

    // Check group size
    const sizeRes = await pool.query(`SELECT COUNT(*)::int as count FROM fyp_members WHERE group_id = $1`, [groupId]);
    if (sizeRes.rows[0].count >= 4) {
      throw { status: 400, message: 'Group has reached the maximum size of 4 members.' };
    }

    // Find student by email
    const studentRes = await pool.query(`SELECT id FROM users WHERE email = $1 AND role = 'student'`, [email]);
    if (studentRes.rows.length === 0) throw { status: 404, message: 'Student not found with this email.' };
    const targetStudentId = studentRes.rows[0].id;

    // Check if target is already in a group
    const checkRes = await pool.query(`SELECT id FROM fyp_members WHERE student_id = $1`, [targetStudentId]);
    if (checkRes.rows.length > 0) {
      throw { status: 409, message: 'This student is already in an FYP group.' };
    }

    const result = await pool.query(
      `INSERT INTO fyp_members (group_id, student_id, role) VALUES ($1, $2, 'Member') RETURNING *`,
      [groupId, targetStudentId]
    );

    // Notify added student
    await pool.query(`INSERT INTO notifications (user_id, message) VALUES ($1, $2)`, 
      [targetStudentId, `You have been added to an FYP group.`]
    );

    return result.rows[0];
  }

  async removeMember(groupId, memberStudentId, requesterId) {
    const reqRes = await pool.query(`SELECT role FROM fyp_members WHERE group_id = $1 AND student_id = $2`, [groupId, requesterId]);
    if (reqRes.rows.length === 0 || reqRes.rows[0].role !== 'Leader') {
      throw { status: 403, message: 'Only the group leader can remove members.' };
    }

    if (memberStudentId === requesterId) {
      throw { status: 400, message: 'Leader cannot remove themselves. Delete the group instead.' };
    }

    await pool.query(`DELETE FROM fyp_members WHERE group_id = $1 AND student_id = $2`, [groupId, memberStudentId]);

    await pool.query(`INSERT INTO notifications (user_id, message) VALUES ($1, $2)`, 
      [memberStudentId, `You have been removed from your FYP group.`]
    );

    return { message: 'Member removed successfully.' };
  }

  async createMilestone(groupId, title, dueDate, requesterId) {
    const result = await pool.query(
      `INSERT INTO fyp_milestones (group_id, title, due_date) VALUES ($1, $2, $3) RETURNING *`,
      [groupId, title, dueDate || null]
    );
    return result.rows[0];
  }

  async submitMilestone(milestoneId, studentId) {
    // Only verify that the milestone belongs to their group
    const mRes = await pool.query(`
      SELECT fm.id 
      FROM fyp_milestones fm 
      JOIN fyp_members mem ON fm.group_id = mem.group_id 
      WHERE fm.id = $1 AND mem.student_id = $2
    `, [milestoneId, studentId]);

    if (mRes.rows.length === 0) throw { status: 403, message: 'Not authorized for this milestone.' };

    const result = await pool.query(
      `UPDATE fyp_milestones SET status = 'Submitted' WHERE id = $1 RETURNING *`,
      [milestoneId]
    );
    return result.rows[0];
  }
}

module.exports = new FypService();
