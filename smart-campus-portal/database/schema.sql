-- =====================================================
-- CUSIT Smart Campus Portal — Full Database Schema
-- Run: psql -U postgres -d smart_campus -f schema.sql
-- =====================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ===================== USERS =====================
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'student')),
  student_id VARCHAR(20),
  created_at TIMESTAMP DEFAULT NOW()
);

-- =================== COMPLAINTS ===================
CREATE TABLE complaints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(50) NOT NULL CHECK (category IN ('Academic','Facilities','Admin','IT','Other')),
  priority VARCHAR(20) NOT NULL CHECK (priority IN ('Low','Medium','High','Critical')),
  status VARCHAR(30) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','In Progress','Resolved','Escalated')),
  admin_response TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ===================== EVENTS =====================
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  event_date TIMESTAMP NOT NULL,
  location VARCHAR(200),
  total_seats INTEGER NOT NULL CHECK (total_seats > 0),
  available_seats INTEGER NOT NULL,
  status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active','Cancelled','Completed')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- ============= EVENT REGISTRATIONS =================
CREATE TABLE event_registrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id),
  student_id UUID NOT NULL REFERENCES users(id),
  registered_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(event_id, student_id)
);

-- ================== FYP GROUPS =====================
CREATE TABLE fyp_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_title VARCHAR(300) NOT NULL,
  description TEXT,
  supervisor_id UUID REFERENCES users(id),
  status VARCHAR(30) DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Rejected','In Progress','Completed')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ================== FYP MEMBERS ====================
CREATE TABLE fyp_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES fyp_groups(id),
  student_id UUID NOT NULL REFERENCES users(id),
  role VARCHAR(50) DEFAULT 'Member',
  joined_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(student_id)
);

-- ================ FYP MILESTONES ===================
CREATE TABLE fyp_milestones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES fyp_groups(id),
  title VARCHAR(200) NOT NULL,
  due_date DATE,
  status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Pending','Submitted','Approved','Rejected')),
  created_at TIMESTAMP DEFAULT NOW()
);

-- ================ ANNOUNCEMENTS ====================
CREATE TABLE announcements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  target_role VARCHAR(20) DEFAULT 'all' CHECK (target_role IN ('all','student','admin')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- ================ NOTIFICATIONS ====================
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- ================= AUDIT LOGS ======================
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  action VARCHAR(200) NOT NULL,
  entity_type VARCHAR(50),
  entity_id UUID,
  created_at TIMESTAMP DEFAULT NOW()
);

-- =====================================================
-- NOTE: Run "npm run seed" to insert seed users.
-- The seed.js script generates proper bcrypt hashes.
-- =====================================================
