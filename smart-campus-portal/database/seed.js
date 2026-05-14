/**
 * Seed Script — Inserts 2 admins + 3 students with bcrypt-hashed passwords.
 * 
 * Usage:  npm run seed
 * All seed passwords: Admin@123
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcrypt');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const SEED_PASSWORD = 'Admin@123';

const users = [
  { full_name: 'Dr. Ahmad Khan',    email: 'admin@cusit.edu.pk',        role: 'admin',   student_id: null },
  { full_name: 'Prof. Sara Malik',  email: 'sara.admin@cusit.edu.pk',   role: 'admin',   student_id: null },
  { full_name: 'Amir Khan',         email: 'amir.student@cusit.edu.pk', role: 'student', student_id: 'STU-2024-001' },
  { full_name: 'Fatima Noor',       email: 'fatima@cusit.edu.pk',       role: 'student', student_id: 'STU-2024-002' },
  { full_name: 'Bilal Ahmed',       email: 'bilal@cusit.edu.pk',        role: 'student', student_id: 'STU-2024-003' },
];

async function seed() {
  const client = await pool.connect();
  try {
    console.log('🌱 Starting seed...');

    const hash = await bcrypt.hash(SEED_PASSWORD, 10);
    console.log(`   Password hash generated for "${SEED_PASSWORD}"`);

    await client.query('BEGIN');

    for (const u of users) {
      const exists = await client.query('SELECT id FROM users WHERE email = $1', [u.email]);
      if (exists.rows.length > 0) {
        console.log(`   ⏭  Skipping ${u.email} (already exists)`);
        continue;
      }

      await client.query(
        `INSERT INTO users (full_name, email, password_hash, role, student_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [u.full_name, u.email, hash, u.role, u.student_id]
      );
      console.log(`   ✅ Inserted ${u.role}: ${u.email}`);
    }

    // Insert sample announcements
    const adminRow = await client.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (adminRow.rows.length > 0) {
      const adminId = adminRow.rows[0].id;
      const annExists = await client.query('SELECT id FROM announcements LIMIT 1');
      if (annExists.rows.length === 0) {
        await client.query(
          `INSERT INTO announcements (title, content, target_role, created_by) VALUES
           ($1, $2, 'all', $3),
           ($4, $5, 'student', $3)`,
          [
            'Welcome to Smart Campus Portal',
            'The CUSIT Smart Campus Portal is now live! Students can file complaints, register for events, and manage FYP projects all in one place.',
            adminId,
            'Semester Registration Open',
            'Spring 2024 semester registration is now open. Please complete your registration before the deadline.'
          ]
        );
        console.log('   ✅ Inserted sample announcements');
      }
    }

    // Insert a sample event
    if (adminRow.rows.length > 0) {
      const adminId = adminRow.rows[0].id;
      const evtExists = await client.query('SELECT id FROM events LIMIT 1');
      if (evtExists.rows.length === 0) {
        await client.query(
          `INSERT INTO events (title, description, event_date, location, total_seats, available_seats, status, created_by) VALUES
           ($1, $2, NOW() + INTERVAL '7 days', $3, 100, 95, 'Active', $4),
           ($5, $6, NOW() + INTERVAL '14 days', $7, 50, 50, 'Active', $4)`,
          [
            'Tech Innovation Summit 2024',
            'Annual technology innovation summit featuring guest speakers, workshops, and project showcases.',
            'Main Auditorium, CUSIT',
            adminId,
            'Career Fair — Spring 2024',
            'Meet top employers and explore internship and job opportunities.',
            'Sports Complex, CUSIT'
          ]
        );
        console.log('   ✅ Inserted sample events');
      }
    }

    await client.query('COMMIT');
    console.log('\n🎉 Seed completed successfully!');
    console.log('──────────────────────────────────');
    console.log('  Login Credentials (all users):');
    console.log('  Password: Admin@123');
    console.log('──────────────────────────────────');
    console.log('  Admin:   admin@cusit.edu.pk');
    console.log('  Admin:   sara.admin@cusit.edu.pk');
    console.log('  Student: amir.student@cusit.edu.pk');
    console.log('  Student: fatima@cusit.edu.pk');
    console.log('  Student: bilal@cusit.edu.pk');
    console.log('──────────────────────────────────');

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seed failed:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
