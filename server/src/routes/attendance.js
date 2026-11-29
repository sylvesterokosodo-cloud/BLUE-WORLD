
import { Router } from 'express';
import crypto from 'crypto';
import db from '../db.js';
import { authRequired } from '../auth.js';

const r = Router();

function lagosNow() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const value = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${value.year}-${value.month}-${value.day} ${value.hour}:${value.minute}:${value.second}`;
}

function lagosToday() {
  return lagosNow().slice(0, 10);
}

function safeKeyMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function processBiometricEvents(events) {
  const affectedDays = new Map();
  let accepted = 0;
  let duplicates = 0;
  let ignored = 0;

  const insertPunch = db.prepare(`
    INSERT OR IGNORE INTO biometric_punches
      (device_id, punch_uid, biometric_user_id, user_id, punch_time,
       status_code, verification_method, raw_payload, event_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'zkteco')
  `);

  const ensureDevice = db.prepare(`
    INSERT INTO biometric_devices (device_id, status, last_sync_at)
    VALUES (?, 'active', ?)
    ON CONFLICT(device_id) DO UPDATE SET
      last_sync_at = excluded.last_sync_at
  `);

  for (const event of events) {
    const deviceSerial = String(event.device_serial || '').trim();
    const eventId = String(event.event_id ?? '').trim();
    const devicePin = String(event.device_pin || '').trim();
    const employeeId = Number(event.employee_id);
    const punchTime = String(event.punch_time || '').trim();

    if (
      !deviceSerial ||
      !eventId ||
      !devicePin ||
      !Number.isSafeInteger(employeeId) ||
      employeeId <= 0 ||
      !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(punchTime)
    ) {
      ignored++;
      continue;
    }

    const parsedTime = new Date(`${punchTime.replace(' ', 'T')}+01:00`);
    if (Number.isNaN(parsedTime.getTime())) {
      ignored++;
      continue;
    }

    const employee = db.prepare(`
      SELECT id FROM users
      WHERE id = ? AND role = 'employee' AND status = 'active'
    `).get(employeeId);

    if (!employee) {
      ignored++;
      continue;
    }

    ensureDevice.run(deviceSerial, lagosNow());

    const result = insertPunch.run(
      deviceSerial,
      eventId,
      devicePin,
      employee.id,
      punchTime,
      Number.isInteger(Number(event.status_code)) ? Number(event.status_code) : 0,
      String(event.verify_type ?? 'unknown'),
      JSON.stringify(event)
    );

    if (result.changes === 0) {
      duplicates++;
      continue;
    }

    accepted++;

    const date = punchTime.slice(0, 10);
    affectedDays.set(`${employee.id}:${date}`, {
      userId: employee.id,
      date,
    });
  }

  // Recalculate each affected employee/day in timestamp order.
  const getPunches = db.prepare(`
    SELECT id, punch_time, device_id
    FROM biometric_punches
    WHERE user_id = ? AND substr(punch_time, 1, 10) = ?
    ORDER BY punch_time ASC, id ASC
  `);

  const updatePunchType = db.prepare(`
    UPDATE biometric_punches
    SET punch_type = ?, attendance_id = ?, processed_at = ?
    WHERE id = ?
  `);

  const upsertAttendance = db.prepare(`
    INSERT INTO attendance
      (user_id, date, source, check_in, check_out,
       first_punch_at, last_punch_at, device_id)
    VALUES (?, ?, 'biometric', ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET
      source = 'biometric',
      check_in = excluded.check_in,
      check_out = excluded.check_out,
      first_punch_at = excluded.first_punch_at,
      last_punch_at = excluded.last_punch_at,
      device_id = excluded.device_id
  `);

  for (const { userId, date } of affectedDays.values()) {
    const punches = getPunches.all(userId, date);
    if (!punches.length) continue;

    const first = punches[0];
    const last = punches[punches.length - 1];
    const finalIsOut = punches.length % 2 === 0;

    upsertAttendance.run(
      userId,
      date,
      first.punch_time,
      finalIsOut ? last.punch_time : null,
      first.punch_time,
      last.punch_time,
      first.device_id
    );

    const attendance = db.prepare(`
      SELECT id FROM attendance WHERE user_id = ? AND date = ?
    `).get(userId, date);

    const processedAt = lagosNow();

    punches.forEach((punch, index) => {
      updatePunchType.run(
        index % 2 === 0 ? 'IN' : 'OUT',
        attendance.id,
        processedAt,
        punch.id
      );
    });
  }

  return { accepted, duplicates, ignored };
}

// Public machine-to-server endpoint.
// It is protected by the shared secret, not a user login.
r.post('/biometric/sync', (req, res) => {
  const expectedKey = process.env.BIOMETRIC_API_KEY;
  const authorization = req.headers.authorization || '';
  const providedKey = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';

  if (!safeKeyMatch(providedKey, expectedKey)) {
    return res.status(401).json({ error: 'Unauthorized biometric sync' });
  }

  const events = req.body?.events;
  if (!Array.isArray(events) || events.length > 500) {
    return res.status(400).json({ error: 'Invalid events batch' });
  }

  try {
    const result = db.transaction(() => processBiometricEvents(events))();
    return res.json({ ok: true, ...result });
  } catch (error) {
    console.error('Biometric sync error:', error);
    return res.status(500).json({ error: 'Biometric batch processing failed' });
  }
});

// All remaining attendance endpoints require a logged-in user.
r.use(authRequired);

// Manual check-in.
r.post('/check-in', (req, res) => {
  const date = lagosToday();
  const time = lagosNow();

  const existing = db.prepare(
    'SELECT * FROM attendance WHERE user_id = ? AND date = ?'
  ).get(req.user.id, date);

  if (existing?.check_in) {
    return res.status(400).json({ error: 'Already checked in today' });
  }

  db.prepare(`
    INSERT INTO attendance (user_id, date, check_in, source, first_punch_at, last_punch_at)
    VALUES (?, ?, ?, 'manual', ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET
      check_in = excluded.check_in,
      source = 'manual',
      first_punch_at = excluded.first_punch_at,
      last_punch_at = excluded.last_punch_at
  `).run(req.user.id, date, time, time, time);

  res.json({ ok: true });
});

// Manual check-out.
r.post('/check-out', (req, res) => {
  const date = lagosToday();
  const time = lagosNow();

  const row = db.prepare(
    'SELECT * FROM attendance WHERE user_id = ? AND date = ?'
  ).get(req.user.id, date);

  if (!row?.check_in) {
    return res.status(400).json({ error: 'Not checked in today' });
  }

  if (row.check_out) {
    return res.status(400).json({ error: 'Already checked out today' });
  }

  db.prepare(`
    UPDATE attendance
    SET check_out = ?, last_punch_at = ?
    WHERE id = ?
  `).run(time, time, row.id);

  res.json({ ok: true });
});

// Attendance visibility is enforced on the server.
r.get('/', (req, res) => {
  const role = req.user.role;

  if (role === 'hr') {
    const rows = db.prepare(`
      SELECT a.*, u.name AS employee, u.department_id,
        d.name AS department
      FROM attendance a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE a.date >= date('now', '-30 day')
      ORDER BY a.date DESC, a.check_in DESC
    `).all();

    return res.json(rows);
  }

  if (role === 'dept_head') {
    const rows = db.prepare(`
      SELECT a.id, a.user_id, a.date,
        u.name AS employee, d.name AS department,
        CASE WHEN a.check_in IS NOT NULL THEN 'Present' ELSE 'No check-in' END AS attendance_status
      FROM attendance a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.department_id = ?
        AND a.date >= date('now', '-30 day')
      ORDER BY a.date DESC, u.name ASC
    `).all(req.user.department_id);

    return res.json(rows);
  }

  if (['gm', 'admin', 'owner'].includes(role)) {
    const rows = db.prepare(`
      SELECT date,
        COUNT(DISTINCT user_id) AS employees_present,
        COUNT(*) AS attendance_records
      FROM attendance
      WHERE date >= date('now', '-30 day')
        AND check_in IS NOT NULL
      GROUP BY date
      ORDER BY date DESC
    `).all();

    return res.json(rows);
  }

  const rows = db.prepare(`
    SELECT * FROM attendance
    WHERE user_id = ?
    ORDER BY date DESC
    LIMIT 60
  `).all(req.user.id);

  return res.json(rows);
});

// An employee can only view their own daily record here.
r.get('/today', (req, res) => {
  const row = db.prepare(`
    SELECT * FROM attendance
    WHERE user_id = ? AND date = ?
  `).get(req.user.id, lagosToday());

  res.json(row || null);
});

// Full punch history is available to HR and the employee concerned.
r.get('/punches/:userId', (req, res) => {
  const targetId = Number(req.params.userId);
  const role = req.user.role;

  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: 'Invalid employee ID' });
  }

  if (role !== 'hr' && req.user.id !== targetId) {
    return res.status(403).json({ error: 'Not authorised to view punch times' });
  }

  const rows = db.prepare(`
    SELECT id, punch_time, punch_type, verification_method, device_id
    FROM biometric_punches
    WHERE user_id = ?
    ORDER BY punch_time DESC
    LIMIT 200
  `).all(targetId);

  res.json(rows);
});

export default r;
