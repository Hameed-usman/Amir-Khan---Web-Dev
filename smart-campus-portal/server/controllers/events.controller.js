/**
 * Events Controller — Handles HTTP requests for event routes.
 * Delegates all business logic to events.service.js.
 */

const eventsService = require('../services/events.service');

class EventsController {
  /**
   * GET /api/events — list all active events (any authenticated user)
   */
  async list(req, res) {
    try {
      const events = await eventsService.listActive();

      // If student, mark which events they're registered for
      if (req.user.role === 'student') {
        for (const event of events) {
          event.is_registered = await eventsService.isRegistered(event.id, req.user.id);
        }
      }

      return res.json({ success: true, data: events });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to load events.',
      });
    }
  }

  /**
   * POST /api/events — create event (admin)
   */
  async create(req, res) {
    try {
      const { title, description, event_date, location, total_seats } = req.body;

      const event = await eventsService.create({
        title, description, event_date, location,
        total_seats: parseInt(total_seats),
        created_by: req.user.id,
      });

      return res.status(201).json({
        success: true, message: 'Event created successfully.', data: event,
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to create event.',
      });
    }
  }

  /**
   * PATCH /api/events/:id — update event (admin)
   */
  async update(req, res) {
    try {
      const { title, description, event_date, location, total_seats } = req.body;

      const event = await eventsService.update(req.params.id, {
        title, description, event_date, location,
        total_seats: total_seats ? parseInt(total_seats) : null,
        adminUserId: req.user.id,
      });

      return res.json({
        success: true, message: 'Event updated successfully.', data: event,
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to update event.',
      });
    }
  }

  /**
   * POST /api/events/:id/register — student registers
   */
  async register(req, res) {
    try {
      const result = await eventsService.register(req.params.id, req.user.id);
      return res.status(201).json({ success: true, message: result.message });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to register.',
      });
    }
  }

  /**
   * DELETE /api/events/:id/register — student cancels registration
   */
  async cancelRegistration(req, res) {
    try {
      const result = await eventsService.cancelRegistration(req.params.id, req.user.id);
      return res.json({ success: true, message: result.message });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to cancel registration.',
      });
    }
  }

  /**
   * GET /api/events/my-registrations — student's history
   */
  async myRegistrations(req, res) {
    try {
      const registrations = await eventsService.getMyRegistrations(req.user.id);
      return res.json({ success: true, data: registrations });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to load registrations.',
      });
    }
  }

  /**
   * PATCH /api/events/:id/cancel — admin cancels event
   */
  async cancelEvent(req, res) {
    try {
      const result = await eventsService.cancelEvent(req.params.id, req.user.id);
      return res.json({ success: true, message: result.message });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to cancel event.',
      });
    }
  }

  /**
   * GET /api/events/:id/registrations — admin sees registered students
   */
  async getRegistrations(req, res) {
    try {
      const registrations = await eventsService.getEventRegistrations(req.params.id);
      return res.json({ success: true, data: registrations });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to load registrations.',
      });
    }
  }

  /**
   * DELETE /api/events/:id — admin deletes event (only if no registrations)
   */
  async delete(req, res) {
    try {
      const result = await eventsService.deleteEvent(req.params.id, req.user.id);
      return res.json({ success: true, message: result.message });
    } catch (err) {
      return res.status(err.status || 500).json({
        success: false, message: err.message || 'Failed to delete event.',
      });
    }
  }
}

module.exports = new EventsController();
