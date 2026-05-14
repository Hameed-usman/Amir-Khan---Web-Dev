/**
 * Express App Entry Point
 * CUSIT Smart Campus Portal — Server
 */

// ─── Load environment variables FIRST ─────────────────
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Core Middleware ──────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Serve Static Files from /public ──────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── API Routes ───────────────────────────────────────
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/complaints', require('./routes/complaints.routes'));
app.use('/api/events', require('./routes/events.routes'));
app.use('/api/fyp', require('./routes/fyp.routes'));
app.use('/api/notifications', require('./routes/notifications.routes'));
app.use('/api/announcements', require('./routes/announcements.routes'));

// ─── Health Check ─────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Catch-All: serve index.html for non-API routes ──
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── 404 Handler ──────────────────────────────────────
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ success: false, message: 'API route not found.' });
  }
  res.status(404).sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── Global Error Handler ─────────────────────────────
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ success: false, message: 'Internal server error.' });
});

// ─── Start Server ─────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('╔═══════════════════════════════════════════╗');
  console.log('║   🎓 CUSIT Smart Campus Portal            ║');
  console.log(`║   🌐 http://localhost:${PORT}                ║`);
  console.log('║   📦 Environment: ' + (process.env.NODE_ENV || 'development') + '            ║');
  console.log('╚═══════════════════════════════════════════╝');
  console.log('');
});

module.exports = app;
