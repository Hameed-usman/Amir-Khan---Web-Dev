/**
 * Complaints Routes — /api/complaints
 *
 * Middleware chain for every route:
 * - auth: verifies JWT token, attaches req.user
 * - roleGuard: enforces role-based access
 *
 * Route order matters: specific paths (/my) before parameterized (/:id).
 */

const express = require('express');
const router = express.Router();
const complaintsController = require('../controllers/complaints.controller');
const auth = require('../middleware/auth');
const roleGuard = require('../middleware/roleGuard');

// ─── Student Routes ───────────────────────────────────

// POST /api/complaints — create complaint (student only)
router.post('/', auth, roleGuard('student'), (req, res) => complaintsController.create(req, res));

// GET /api/complaints/my — student gets own complaints
router.get('/my', auth, roleGuard('student'), (req, res) => complaintsController.getMyComplaints(req, res));

// ─── Admin Routes ─────────────────────────────────────

// GET /api/complaints — admin gets all complaints (runs escalation check)
router.get('/', auth, roleGuard('admin'), (req, res) => complaintsController.getAll(req, res));

// PATCH /api/complaints/:id/status — admin updates status + response
router.patch('/:id/status', auth, roleGuard('admin'), (req, res) => complaintsController.updateStatus(req, res));

// DELETE /api/complaints/:id — admin soft-delete (only if Resolved)
router.delete('/:id', auth, roleGuard('admin'), (req, res) => complaintsController.delete(req, res));

// ─── Shared Route ─────────────────────────────────────

// GET /api/complaints/:id — get single complaint (student sees own, admin sees any)
router.get('/:id', auth, (req, res) => complaintsController.getById(req, res));

module.exports = router;
