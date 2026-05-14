const express = require('express');
const router = express.Router();
const fypController = require('../controllers/fyp.controller');
const auth = require('../middleware/auth');
const roleGuard = require('../middleware/roleGuard');

// ADMIN routes
router.get('/supervisors', auth, roleGuard('admin'), (req, res) => fypController.getSupervisors(req, res));
router.get('/groups', auth, roleGuard('admin'), (req, res) => fypController.getAllGroups(req, res));
router.get('/groups/:id', auth, roleGuard('admin'), (req, res) => fypController.getGroupDetails(req, res));
router.patch('/groups/:id/status', auth, roleGuard('admin'), (req, res) => fypController.updateGroupStatus(req, res));
router.patch('/groups/:id/supervisor', auth, roleGuard('admin'), (req, res) => fypController.assignSupervisor(req, res));
router.patch('/milestones/:id/review', auth, roleGuard('admin'), (req, res) => fypController.reviewMilestone(req, res));

// STUDENT routes
router.post('/groups', auth, roleGuard('student'), (req, res) => fypController.createGroup(req, res));
router.get('/my-group', auth, roleGuard('student'), (req, res) => fypController.getMyGroup(req, res));
router.post('/groups/:id/members', auth, roleGuard('student'), (req, res) => fypController.addMember(req, res));
router.delete('/groups/:id/members/:studentId', auth, roleGuard('student'), (req, res) => fypController.removeMember(req, res));
router.post('/groups/:id/milestones', auth, roleGuard('student'), (req, res) => fypController.createMilestone(req, res));
router.patch('/milestones/:id', auth, roleGuard('student'), (req, res) => fypController.submitMilestone(req, res));

module.exports = router;
