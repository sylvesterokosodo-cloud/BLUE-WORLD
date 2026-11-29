
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(path.join(__dirname, '..', 'blueworld.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

// Original tables. Existing data is preserved.
db.exec(`
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  description TEXT,
  head_id INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  department_id INTEGER,
  phone TEXT,
  avatar_path TEXT,
  status TEXT DEFAULT 'active',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS applicants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  dob TEXT,
  address TEXT,
  qualification TEXT,
  department_applied TEXT,
  position_applied TEXT,
  photo_path TEXT,
  cv_path TEXT,
  status TEXT DEFAULT 'pending',
  gm_notes TEXT,
  reviewed_by INTEGER,
  reviewed_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT,
  status TEXT DEFAULT 'pending',
  reviewed_by INTEGER,
  reviewed_at TEXT,
  review_notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appraisals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  period TEXT NOT NULL,
  self_rating INTEGER,
  self_comments TEXT,
  manager_rating INTEGER,
  manager_comments TEXT,
  status TEXT DEFAULT 'pending',
  reviewed_by INTEGER,
  reviewed_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  check_in TEXT,
  check_out TEXT,
  UNIQUE(user_id, date)
);

CREATE TABLE IF NOT EXISTS visitors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  purpose TEXT,
  host TEXT,
  time_in TEXT DEFAULT (datetime('now')),
  time_out TEXT,
  logged_by INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  link TEXT,
  read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

// Safe, repeatable column migrations.
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

const migrations = db.transaction(() => {
  // Employee probation and confirmation.
  ensureColumn('users', 'probation_start_date', 'TEXT');
  ensureColumn('users', 'probation_end_date', 'TEXT');
  ensureColumn('users', 'confirmation_status', "TEXT DEFAULT 'not_started'");
  ensureColumn('users', 'confirmed_at', 'TEXT');
  ensureColumn('users', 'confirmed_by', 'INTEGER');
  ensureColumn('users', 'employment_status', "TEXT DEFAULT 'active'");

  // Leave workflow tracking.
  ensureColumn('leave_requests', 'current_stage', "TEXT DEFAULT 'department_head'");
  ensureColumn('leave_requests', 'final_decision_by', 'INTEGER');
  ensureColumn('leave_requests', 'final_decision_at', 'TEXT');

  // Appraisal workflow tracking.
  ensureColumn('appraisals', 'current_stage', "TEXT DEFAULT 'employee'");
  ensureColumn('appraisals', 'hr_reviewed_by', 'INTEGER');
  ensureColumn('appraisals', 'hr_reviewed_at', 'TEXT');
  ensureColumn('appraisals', 'hr_review_notes', 'TEXT');
  ensureColumn('appraisals', 'final_rating', 'REAL');

  // Attendance source and device information.
  ensureColumn('attendance', 'source', "TEXT DEFAULT 'manual'");
  ensureColumn('attendance', 'device_id', 'TEXT');
  ensureColumn('attendance', 'first_punch_at', 'TEXT');
  ensureColumn('attendance', 'last_punch_at', 'TEXT');

  // Visitor appointment, entry and departure tracking.
  ensureColumn('visitors', 'visit_type', "TEXT DEFAULT 'walk_in'");
  ensureColumn('visitors', 'department_id', 'INTEGER');
  ensureColumn('visitors', 'host_user_id', 'INTEGER');
  ensureColumn('visitors', 'appointment_at', 'TEXT');
  ensureColumn('visitors', 'appointment_created_by', 'INTEGER');
  ensureColumn('visitors', 'access_code', 'TEXT');
  ensureColumn('visitors', 'access_code_expires_at', 'TEXT');
  ensureColumn('visitors', 'host_status', "TEXT DEFAULT 'not_requested'");
  ensureColumn('visitors', 'host_confirmed_at', 'TEXT');
  ensureColumn('visitors', 'entry_authorised_by', 'INTEGER');
  ensureColumn('visitors', 'entry_authorised_at', 'TEXT');
  ensureColumn('visitors', 'host_finished_at', 'TEXT');
  ensureColumn('visitors', 'checkout_alert_sent_at', 'TEXT');
  ensureColumn('visitors', 'visit_status', "TEXT DEFAULT 'inside'");
  ensureColumn('visitors', 'checked_out_by', 'INTEGER');

  // Notification classification and workflow references.
  ensureColumn('notifications', 'category', 'TEXT');
  ensureColumn('notifications', 'related_type', 'TEXT');
  ensureColumn('notifications', 'related_id', 'INTEGER');

  // Workflow and audit tables.
  db.exec(`
    CREATE TABLE IF NOT EXISTS leave_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      leave_request_id INTEGER NOT NULL,
      stage TEXT NOT NULL,
      approver_id INTEGER,
      decision TEXT NOT NULL,
      notes TEXT,
      decided_at TEXT DEFAULT (datetime('now')),
      UNIQUE(leave_request_id, stage)
    );

    CREATE TABLE IF NOT EXISTS appraisal_criteria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER,
      title TEXT NOT NULL,
      description TEXT,
      weight REAL DEFAULT 1,
      active INTEGER DEFAULT 1,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS appraisal_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appraisal_id INTEGER NOT NULL,
      criteria_id INTEGER NOT NULL,
      employee_rating INTEGER,
      employee_comment TEXT,
      manager_rating INTEGER,
      manager_comment TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(appraisal_id, criteria_id)
    );

    CREATE TABLE IF NOT EXISTS biometric_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT UNIQUE NOT NULL,
      device_name TEXT,
      location TEXT,
      ip_address TEXT,
      status TEXT DEFAULT 'active',
      last_sync_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS biometric_punches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      punch_uid TEXT,
      biometric_user_id TEXT NOT NULL,
      user_id INTEGER,
      punch_time TEXT NOT NULL,
      punch_type TEXT,
      verification_method TEXT,
      attendance_id INTEGER,
      raw_payload TEXT,
      processed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(device_id, punch_uid)
    );

    CREATE TABLE IF NOT EXISTS visitor_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      performed_by INTEGER,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS confirmation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      notes TEXT,
      changed_by INTEGER,
      changed_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reminder_type TEXT NOT NULL,
      related_type TEXT NOT NULL,
      related_id INTEGER NOT NULL,
      recipient_id INTEGER NOT NULL,
      due_at TEXT,
      sent_at TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(reminder_type, related_type, related_id, recipient_id)
    );

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Additional biometric event information.
  ensureColumn('biometric_punches', 'status_code', 'INTEGER');
  ensureColumn('biometric_punches', 'event_source', "TEXT DEFAULT 'zkteco'");

  // Performance indexes.
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_department
      ON users(department_id);

    CREATE INDEX IF NOT EXISTS idx_leave_user
      ON leave_requests(user_id);

    CREATE INDEX IF NOT EXISTS idx_leave_status
      ON leave_requests(status, current_stage);

    CREATE INDEX IF NOT EXISTS idx_leave_approvals_request
      ON leave_approvals(leave_request_id);

    CREATE INDEX IF NOT EXISTS idx_appraisals_user
      ON appraisals(user_id);

    CREATE INDEX IF NOT EXISTS idx_appraisals_stage
      ON appraisals(status, current_stage);

    CREATE INDEX IF NOT EXISTS idx_attendance_date
      ON attendance(date);

    CREATE INDEX IF NOT EXISTS idx_attendance_user_date
      ON attendance(user_id, date);

    CREATE INDEX IF NOT EXISTS idx_biometric_punch_user
      ON biometric_punches(biometric_user_id, punch_time);

    CREATE INDEX IF NOT EXISTS idx_biometric_user_day
      ON biometric_punches(user_id, punch_time);

    CREATE INDEX IF NOT EXISTS idx_biometric_device_time
      ON biometric_punches(device_id, punch_time);

    CREATE INDEX IF NOT EXISTS idx_visitors_status
      ON visitors(visit_status);

    CREATE INDEX IF NOT EXISTS idx_notifications_user
      ON notifications(user_id, read);

    CREATE INDEX IF NOT EXISTS idx_reminders_status
      ON system_reminders(status, due_at);
  `);

  db.prepare(`
    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (1)
  `).run();

  db.prepare(`
    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (2)
  `).run();
});

migrations();

export default db;
