const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const { seedDatabase } = require("./seed");

const storageDir = path.join(process.cwd(), "storage");
fs.mkdirSync(storageDir, { recursive: true });

const db = new Database(path.join(storageDir, "intern-platform.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

const schema = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK (role IN ('student', 'industry', 'admin')),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS student_profiles (
    user_id INTEGER PRIMARY KEY,
    headline TEXT,
    college TEXT,
    degree TEXT,
    graduation_year INTEGER,
    skills TEXT,
    location TEXT,
    phone TEXT,
    portfolio_url TEXT,
    bio TEXT,
    resume_path TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS industry_profiles (
    user_id INTEGER PRIMARY KEY,
    company_name TEXT NOT NULL,
    industry TEXT,
    website TEXT,
    location TEXT,
    contact_person TEXT,
    description TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS internships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    industry_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    work_mode TEXT NOT NULL CHECK (work_mode IN ('On-site', 'Remote', 'Hybrid')),
    industry TEXT NOT NULL,
    duration_weeks INTEGER NOT NULL,
    stipend TEXT,
    description TEXT NOT NULL,
    requirements TEXT NOT NULL,
    application_deadline TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'archived')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (industry_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    internship_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    cover_letter TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'applied' CHECK (
      status IN ('applied', 'under_review', 'shortlisted', 'interview_scheduled', 'accepted', 'rejected', 'withdrawn')
    ),
    interview_at TEXT,
    industry_notes TEXT,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (internship_id, student_id),
    FOREIGN KEY (internship_id) REFERENCES internships (id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('student', 'industry', 'admin')),
    body TEXT NOT NULL,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('internship', 'application', 'message')),
    target_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    admin_notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TEXT,
    FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    role TEXT,
    action TEXT NOT NULL,
    metadata TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
  CREATE INDEX IF NOT EXISTS idx_internships_status ON internships (status);
  CREATE INDEX IF NOT EXISTS idx_internships_industry ON internships (industry);
  CREATE INDEX IF NOT EXISTS idx_applications_student ON applications (student_id);
  CREATE INDEX IF NOT EXISTS idx_applications_internship ON applications (internship_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, is_read);
  CREATE INDEX IF NOT EXISTS idx_reports_status ON reports (status);
  CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs (created_at DESC);
`;

function initializeDatabase() {
  db.exec(schema);
  seedDatabase(db);
}

module.exports = {
  db,
  initializeDatabase
};
