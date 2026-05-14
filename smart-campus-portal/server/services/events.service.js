/**
 * Events Service — Business logic for event management & registration.
 * 
 * Critical: All seat operations use pool.connect() with dedicated client
 * for proper transaction support (BEGIN/COMMIT/ROLLBACK).
 * pool.query() auto-returns connections between calls and breaks transactions.
 */

const pool = require('../db');

class EventsService {
  // ─── List all active events ──────────────────────────
  async listActive() {
    const result = await pool.query(`
      SELECT e.*, u.full_name as created_by_name,
        (SELECT COUNT(*)::int FROM event_registrations WHERE event_id = e.id) as registration_count
      FROM events e
      LEFT JOIN users u ON e.created_by = u.id
      ORDER BY e.event_date ASC
    `);
    return result.rows;
  }

  // ─── Get single event with details ───────────────────
  async getById(eventId) {
    const result = await pool.query(`
      SELECT e.*, u.full_name as created_by_name,
        (SELECT COUNT(*)::int FROM event_registrations WHERE event_id = e.id) as registration_count
      FROM events e
      LEFT JOIN users u ON e.created_by = u.id
      WHERE e.id = $1
    `, [eventId]);

    if (result.rows.length === 0) {
      throw { status: 404, message: 'Event not found.' };
    }
    return result.rows[0];
  }

  // ─── Create event (admin) ───────────────────────────
  async create({ title, description, event_date, location, total_seats, created_by }) {
    if (!title || !event_date || !location || !total_seats) {
      throw { status: 400, message: 'Title, date, location, and total seats are required.' };
    }

    if (total_seats < 1) {
      throw { status: 400, message: 'Total seats must be at least 1.' };
    }

    const result = await pool.query(`
      INSERT INTO events (title, description, event_date, location, total_seats, available_seats, created_by)
      VALUES ($1, $2, $3, $4, $5, $5, $6)
      RETURNING *
    `, [title, description || null, event_date, location, total_seats, created_by]);

    const event = result.rows[0];

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [created_by, 'EVENT_CREATED', 'events', event.id]
    );

    return event;
  }

  // ─── Update event (admin) ───────────────────────────
  async update(eventId, { title, description, event_date, location, total_seats, adminUserId }) {
    const existing = await this.getById(eventId);

    // If total_seats changed, adjust available_seats proportionally
    let newAvailable = existing.available_seats;
    if (total_seats && total_seats !== existing.total_seats) {
      const registered = existing.total_seats - existing.available_seats;
      newAvailable = total_seats - registered;
      if (newAvailable < 0) {
        throw { status: 400, message: `Cannot reduce seats below registered count (${registered} registered).` };
      }
    }

    const result = await pool.query(`
      UPDATE events SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        event_date = COALESCE($3, event_date),
        location = COALESCE($4, location),
        total_seats = COALESCE($5, total_seats),
        available_seats = $6
      WHERE id = $7
      RETURNING *
    `, [
      title || null, description || null, event_date || null,
      location || null, total_seats || null, newAvailable, eventId
    ]);

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [adminUserId, 'EVENT_UPDATED', 'events', eventId]
    );

    return result.rows[0];
  }

  // ─── Register student (TRANSACTION with dedicated client) ──
  async register(eventId, studentId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Lock the row to prevent race conditions
      const eventRes = await client.query(
        `SELECT id, title, available_seats, status FROM events WHERE id = $1 FOR UPDATE`,
        [eventId]
      );

      if (eventRes.rows.length === 0) {
        await client.query('ROLLBACK');
        throw { status: 404, message: 'Event not found.' };
      }

      const event = eventRes.rows[0];

      if (event.status !== 'Active') {
        await client.query('ROLLBACK');
        throw { status: 400, message: 'This event is no longer active.' };
      }

      if (event.available_seats <= 0) {
        await client.query('ROLLBACK');
        throw { status: 409, message: 'No seats available. This event is full.' };
      }

      // Check duplicate registration (DB UNIQUE constraint is backup)
      const dupCheck = await client.query(
        `SELECT id FROM event_registrations WHERE event_id = $1 AND student_id = $2`,
        [eventId, studentId]
      );
      if (dupCheck.rows.length > 0) {
        await client.query('ROLLBACK');
        throw { status: 409, message: 'You are already registered for this event.' };
      }

      // Insert registration
      await client.query(
        `INSERT INTO event_registrations (event_id, student_id) VALUES ($1, $2)`,
        [eventId, studentId]
      );

      // Decrement available seats atomically
      await client.query(
        `UPDATE events SET available_seats = available_seats - 1 WHERE id = $1`,
        [eventId]
      );

      await client.query('COMMIT');

      // Post-transaction: audit log + notification (non-critical, use pool)
      await pool.query(
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
         VALUES ($1, $2, $3, $4)`,
        [studentId, 'EVENT_REGISTERED', 'events', eventId]
      );

      await pool.query(
        `INSERT INTO notifications (user_id, message)
         VALUES ($1, $2)`,
        [studentId, `You have successfully registered for "${event.title}".`]
      );

      return { message: `Successfully registered for "${event.title}".` };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  // ─── Cancel registration (TRANSACTION with dedicated client) ──
  async cancelRegistration(eventId, studentId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Check registration exists
      const regRes = await client.query(
        `SELECT id FROM event_registrations WHERE event_id = $1 AND student_id = $2`,
        [eventId, studentId]
      );
      if (regRes.rows.length === 0) {
        await client.query('ROLLBACK');
        throw { status: 404, message: 'You are not registered for this event.' };
      }

      // Lock event row
      const eventRes = await client.query(
        `SELECT id, title FROM events WHERE id = $1 FOR UPDATE`,
        [eventId]
      );

      // Delete registration
      await client.query(
        `DELETE FROM event_registrations WHERE event_id = $1 AND student_id = $2`,
        [eventId, studentId]
      );

      // Increment available seats back
      await client.query(
        `UPDATE events SET available_seats = available_seats + 1 WHERE id = $1`,
        [eventId]
      );

      await client.query('COMMIT');

      const eventTitle = eventRes.rows[0] ? eventRes.rows[0].title : 'the event';

      // Post-transaction: audit log
      await pool.query(
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
         VALUES ($1, $2, $3, $4)`,
        [studentId, 'EVENT_REGISTRATION_CANCELLED', 'events', eventId]
      );

      return { message: `Registration for "${eventTitle}" cancelled.` };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  // ─── Student's registration history ──────────────────
  async getMyRegistrations(studentId) {
    const result = await pool.query(`
      SELECT er.id as registration_id, er.registered_at,
             e.id as event_id, e.title, e.description, e.event_date, e.location,
             e.total_seats, e.available_seats, e.status
      FROM event_registrations er
      JOIN events e ON er.event_id = e.id
      WHERE er.student_id = $1
      ORDER BY er.registered_at DESC
    `, [studentId]);
    return result.rows;
  }

  // ─── Cancel event (admin) — notify all registrants ──
  async cancelEvent(eventId, adminUserId) {
    const event = await this.getById(eventId);

    if (event.status === 'Cancelled') {
      throw { status: 400, message: 'Event is already cancelled.' };
    }

    // Get all registered students BEFORE cancelling
    const registrations = await pool.query(
      `SELECT student_id FROM event_registrations WHERE event_id = $1`,
      [eventId]
    );

    // Update event status
    await pool.query(
      `UPDATE events SET status = 'Cancelled' WHERE id = $1`,
      [eventId]
    );

    // Notify all registered students with exact message template
    for (const reg of registrations.rows) {
      await pool.query(
        `INSERT INTO notifications (user_id, message)
         VALUES ($1, $2)`,
        [reg.student_id, `Event '${event.title}' has been cancelled. Your registration has been removed.`]
      );
    }

    // Restore available seats (set to total since event is cancelled)
    await pool.query(
      `UPDATE events SET available_seats = total_seats WHERE id = $1`,
      [eventId]
    );

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [adminUserId, 'EVENT_CANCELLED', 'events', eventId]
    );

    return { message: `Event "${event.title}" cancelled. ${registrations.rows.length} student(s) notified.` };
  }

  // ─── List registrations for an event (admin) ────────
  async getEventRegistrations(eventId) {
    // Verify event exists
    await this.getById(eventId);

    const result = await pool.query(`
      SELECT er.id as registration_id, er.registered_at,
             u.id as student_id, u.full_name, u.email, u.student_id as roll_number
      FROM event_registrations er
      JOIN users u ON er.student_id = u.id
      WHERE er.event_id = $1
      ORDER BY er.registered_at ASC
    `, [eventId]);
    return result.rows;
  }

  // ─── Delete event (admin) — only if no registrations ─
  async deleteEvent(eventId, adminUserId) {
    const event = await this.getById(eventId);

    const regCount = await pool.query(
      `SELECT COUNT(*)::int as count FROM event_registrations WHERE event_id = $1`,
      [eventId]
    );

    if (regCount.rows[0].count > 0) {
      throw { status: 400, message: `Cannot delete event with ${regCount.rows[0].count} registration(s). Cancel the event first.` };
    }

    await pool.query(`DELETE FROM events WHERE id = $1`, [eventId]);

    // Audit log
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, $4)`,
      [adminUserId, 'EVENT_DELETED', 'events', eventId]
    );

    return { message: 'Event deleted successfully.' };
  }

  // ─── Check if student is registered for event ───────
  async isRegistered(eventId, studentId) {
    const result = await pool.query(
      `SELECT id FROM event_registrations WHERE event_id = $1 AND student_id = $2`,
      [eventId, studentId]
    );
    return result.rows.length > 0;
  }
}

module.exports = new EventsService();
