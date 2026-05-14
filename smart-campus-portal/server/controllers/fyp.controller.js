const fypService = require('../services/fyp.service');

class FypController {

  // ADMIN
  async getAllGroups(req, res) {
    try {
      const groups = await fypService.getAllGroups();
      res.json({ success: true, data: groups });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async getGroupDetails(req, res) {
    try {
      const group = await fypService.getGroupDetails(req.params.id);
      res.json({ success: true, data: group });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async updateGroupStatus(req, res) {
    try {
      const group = await fypService.updateGroupStatus(req.params.id, req.body.status, req.user.id);
      res.json({ success: true, data: group, message: 'Status updated' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async assignSupervisor(req, res) {
    try {
      const group = await fypService.assignSupervisor(req.params.id, req.body.supervisor_id, req.user.id);
      res.json({ success: true, data: group, message: 'Supervisor assigned' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async getSupervisors(req, res) {
    try {
      const supervisors = await fypService.getSupervisors();
      res.json({ success: true, data: supervisors });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async reviewMilestone(req, res) {
    try {
      const ms = await fypService.reviewMilestone(req.params.id, req.body.status, req.user.id);
      res.json({ success: true, data: ms, message: 'Milestone reviewed' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }


  // STUDENT
  async createGroup(req, res) {
    try {
      const { project_title, description } = req.body;
      const group = await fypService.createGroup(project_title, description, req.user.id);
      res.status(201).json({ success: true, data: group, message: 'FYP group created' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async getMyGroup(req, res) {
    try {
      const group = await fypService.getMyGroup(req.user.id);
      res.json({ success: true, data: group });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async addMember(req, res) {
    try {
      const mem = await fypService.addMemberByEmail(req.params.id, req.body.email, req.user.id);
      res.status(201).json({ success: true, data: mem, message: 'Member added' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async removeMember(req, res) {
    try {
      const result = await fypService.removeMember(req.params.id, req.params.studentId, req.user.id);
      res.json({ success: true, message: result.message });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async createMilestone(req, res) {
    try {
      const ms = await fypService.createMilestone(req.params.id, req.body.title, req.body.due_date, req.user.id);
      res.status(201).json({ success: true, data: ms, message: 'Milestone created' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  async submitMilestone(req, res) {
    try {
      const ms = await fypService.submitMilestone(req.params.id, req.user.id);
      res.json({ success: true, data: ms, message: 'Milestone submitted' });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }
}

module.exports = new FypController();
