/**
 * Complaints Controller — Handles HTTP requests for complaint routes.
 * Delegates all business logic to complaints.service.js.
 */

const complaintsService = require('../services/complaints.service');

class ComplaintsController {
  /**
   * POST /api/complaints — Student creates a complaint.
   */
  async create(req, res) {
    try {
      const { title, description, category, priority } = req.body;
      const student_id = req.user.id;

      const complaint = await complaintsService.create({
        student_id,
        title,
        description,
        category,
        priority,
      });

      return res.status(201).json({
        success: true,
        message: 'Complaint submitted successfully.',
        data: complaint,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({
        success: false,
        message: err.message || 'Failed to create complaint.',
      });
    }
  }

  /**
   * GET /api/complaints/my — Student gets own complaints.
   */
  async getMyComplaints(req, res) {
    try {
      const complaints = await complaintsService.getMyComplaints(req.user.id);

      return res.json({
        success: true,
        data: complaints,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({
        success: false,
        message: err.message || 'Failed to load complaints.',
      });
    }
  }

  /**
   * GET /api/complaints/:id — Get single complaint.
   * Students can only view their own; admins can view any.
   */
  async getById(req, res) {
    try {
      const complaintId = req.params.id;
      const studentId = req.user.role === 'student' ? req.user.id : null;

      const complaint = await complaintsService.getById(complaintId, studentId);

      return res.json({
        success: true,
        data: complaint,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({
        success: false,
        message: err.message || 'Failed to load complaint.',
      });
    }
  }

  /**
   * GET /api/complaints — Admin gets all complaints.
   * Runs auto-escalation check first.
   */
  async getAll(req, res) {
    try {
      const { status, priority, category, search } = req.query;

      const complaints = await complaintsService.getAllAdmin({ status, priority, category, search });
      const counts = await complaintsService.getStatusCounts();

      return res.json({
        success: true,
        data: complaints,
        counts,
      });
    } catch (err) {
      const errStatus = err.status || 500;
      return res.status(errStatus).json({
        success: false,
        message: err.message || 'Failed to load complaints.',
      });
    }
  }

  /**
   * PATCH /api/complaints/:id/status — Admin updates status + optional response.
   */
  async updateStatus(req, res) {
    try {
      const complaintId = req.params.id;
      const { status, admin_response } = req.body;

      if (!status) {
        return res.status(400).json({
          success: false,
          message: 'Status is required.',
        });
      }

      const updated = await complaintsService.updateStatus({
        complaintId,
        status,
        admin_response,
        adminUserId: req.user.id,
      });

      return res.json({
        success: true,
        message: 'Complaint updated successfully.',
        data: updated,
      });
    } catch (err) {
      const errStatus = err.status || 500;
      return res.status(errStatus).json({
        success: false,
        message: err.message || 'Failed to update complaint.',
      });
    }
  }

  /**
   * DELETE /api/complaints/:id — Admin soft-deletes (only if Resolved).
   */
  async delete(req, res) {
    try {
      const result = await complaintsService.deleteComplaint(req.params.id, req.user.id);

      return res.json({
        success: true,
        message: result.message,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({
        success: false,
        message: err.message || 'Failed to delete complaint.',
      });
    }
  }
}

module.exports = new ComplaintsController();
