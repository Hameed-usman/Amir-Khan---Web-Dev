/**
 * Events Routes — /api/events
 *
 * Middleware chain for every route:
 * - auth: verifies JWT token, attaches req.user
 * - roleGuard: enforces role-based access
 *
 * Route order matters: specific paths before parameterized (/:id).
 */

const express = require('express');
const router = express.Router();
const eventsController = require('../controllers/events.controller');
const auth = require('../middleware/auth');
const roleGuard = require('../middleware/roleGuard');

// ─── Student-specific routes (before /:id) ────────────

// GET /api/events/my-registrations — student's registration history
router.get('/my-registrations', auth, roleGuard('student'), (req, res) => eventsController.myRegistrations(req, res));

// ─── Public authenticated route ───────────────────────

// GET /api/events — list all active events (any authenticated user)
router.get('/', auth, (req, res) => eventsController.list(req, res));

// ─── Admin routes ─────────────────────────────────────

// POST /api/events — create event (admin only)
router.post('/', auth, roleGuard('admin'), (req, res) => eventsController.create(req, res));

// PATCH /api/events/:id — update event (admin only)
router.patch('/:id', auth, roleGuard('admin'), (req, res) => eventsController.update(req, res));

// PATCH /api/events/:id/cancel — cancel event (admin only)
router.patch('/:id/cancel', auth, roleGuard('admin'), (req, res) => eventsController.cancelEvent(req, res));

// GET /api/events/:id/registrations — list registered students (admin only)
router.get('/:id/registrations', auth, roleGuard('admin'), (req, res) => eventsController.getRegistrations(req, res));

// DELETE /api/events/:id — delete event (admin only, no registrations)
router.delete('/:id', auth, roleGuard('admin'), (req, res) => eventsController.delete(req, res));

// ─── Student registration routes ──────────────────────

// POST /api/events/:id/register — register for event (student)
router.post('/:id/register', auth, roleGuard('student'), (req, res) => eventsController.register(req, res));

// DELETE /api/events/:id/register — cancel registration (student)
router.delete('/:id/register', auth, roleGuard('student'), (req, res) => eventsController.cancelRegistration(req, res));

module.exports = router;
