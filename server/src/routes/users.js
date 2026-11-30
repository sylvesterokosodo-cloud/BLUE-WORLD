
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';
import { upload } from '../upload.js';

const r = Router();

const ROLES = [
  'owner', 'admin', 'gm', 'hr',
  'dept_head', 'security', 'employee'
];

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function getActiveHrUsers() {
  return db.prepare(`
    SELECT id
    FROM users
    WHERE role = 'hr' AND status = 'active'
  `).all();
}

function scheduleProbationReminders(userId, endDate) {
  const hrUsers = getActiveHrUsers();

  const schedule = db.transaction(() => {
    db.prepare(`
      DELETE FROM system_reminders
      WHERE related_type = 'employee'
        AND related_id = ?
        AND reminder_type IN ('probation_approaching', 'probation_due')
        AND status = 'pending'
    `).run(userId);

    const insert = db.prepare(`
      INSERT INTO system_reminders (
        reminder_type,
        related_type,
        related_id,
        recipient_id,
        due_at,
        status
      )
      VALUES (?, 'employee', ?, ?, ?, 'pending')
    `);

    for (const hr of hrUsers) {
      insert.run(
        'probation_approaching',
        userId,
        hr.id,
        `${endDate} 09:00:00`
      );

      insert.run(
        'probation_due',
        userId,
        hr.id,
        `${endDate} 09:00:00`
      );
    }
  });

  schedule();
}

// -----------------------------------------------------
// EMPLOYEE DIRECTORY
// -----------------------------------------------------  

r.get(
  '/',
  authRequired,
  allow('owner', 'admin', 'gm', 'hr', 'dept_head'),
  (req, res) => {
    const select = `
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u.department_id,
        d.name AS department,
        u.phone,
        u.avatar_path,
        u.status,
        u.created_at,
        u.probation_start_date,
        u.probation_end_date,
        u.confirmation_status,
        u.confirmed_at,
        u.confirmed_by,
        u.employment_status,
        confirmer.name AS confirmed_by_name
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      LEFT JOIN users confirmer ON confirmer.id = u.confirmed_by
    `;

    const rows = req.user.role === 'dept_head'
      ? db.prepare(`
          ${select}
          WHERE u.department_id = ?
          ORDER BY u.created_at DESC
        `).all(req.user.department_id || -1)
      : db.prepare(`
          ${select}
          ORDER BY u.created_at DESC
        `).all();

    res.json(rows);
  }
);

// -----------------------------------------------------
// PROBATION DASHBOARD
// -----------------------------------------------------

r.get(
  '/probation',
  authRequired,
  allow('hr', 'admin', 'owner'),
  (req, res) => {
    const rows = db.prepare(`
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.department_id,
        d.name AS department,
        u.probation_start_date,
        u.probation_end_date,
        u.confirmation_status,
        u.confirmed_at,
        u.employment_status,
        CAST(
          julianday(u.probation_end_date) - julianday(date('now'))
          AS INTEGER
        ) AS days_remaining
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.employment_status = 'active'
        AND u.probation_end_date IS NOT NULL
        AND u.confirmation_status != 'confirmed'
      ORDER BY u.probation_end_date ASC
    `).all();

    res.json(rows);
  }
);

// -----------------------------------------------------
// CONFIRMATION HISTORY
// -----------------------------------------------------

r.get(
  '/:id/confirmation-history',
  authRequired,
  allow('hr', 'admin', 'owner'),
  (req, res) => {
    const employee = db.prepare(`
      SELECT id, name
      FROM users
      WHERE id = ?
    `).get(Number(req.params.id));

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const history = db.prepare(`
      SELECT
        h.*,
        u.name AS changed_by_name
      FROM confirmation_history h
      LEFT JOIN users u ON u.id = h.changed_by
      WHERE h.user_id = ?
      ORDER BY h.changed_at DESC
    `).all(employee.id);

    res.json(history);
  }
);

// -----------------------------------------------------
// CREATE USER
// -----------------------------------------------------

r.post(
  '/',
  authRequired,
  allow('owner', 'admin'),
  (req, res) => {
    const {
      name,
      email,
      password,
      role,
      department_id,
      phone
    } = req.body || {};

    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Missing required fields.' });
    }

    if (!ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    if (db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)) {
      return res.status(409).json({ error: 'Email already exists.' });
    }

    if (department_id && !db.prepare('SELECT id FROM departments WHERE id = ?').get(Number(department_id))) {
      return res.status(400).json({ error: 'Invalid department.' });
    }

    try {
      const info = db.prepare(`
        INSERT INTO users (
          name, email, password_hash, role,
          department_id, phone
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        String(name).trim(),
        normalizedEmail,
        bcrypt.hashSync(password, 10),
        role,
        department_id || null,
        phone || null
      );

      notify(
        Number(info.lastInsertRowid),
        'Welcome to BLUE WORLD',
        'Your account has been created.',
        '/profile'
      );

      res.status(201).json({
        id: Number(info.lastInsertRowid)
      });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(500).json({ error: 'Could not create user.' });
    }
  }
);

// -----------------------------------------------------
// SET OR UPDATE PROBATION PERIOD
// -----------------------------------------------------

r.patch(
  '/:id/probation',
  authRequired,
  allow('hr', 'admin', 'owner'),
  (req, res) => {
    const id = Number(req.params.id);
    const { probation_start_date, probation_end_date, notes } = req.body || {};

    if (
      !validDate(probation_start_date) ||
      !validDate(probation_end_date)
    ) {
      return res.status(400).json({
        error: 'Valid probation start and end dates are required.'
      });
    }

    if (probation_end_date <= probation_start_date) {
      return res.status(400).json({
        error: 'Probation end date must be later than the start date.'
      });
    }

    const employee = db.prepare(`
      SELECT *
      FROM users
      WHERE id = ?
    `).get(id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    if (employee.role !== 'employee') {
      return res.status(400).json({
        error: 'Probation can only be assigned to employee accounts.'
      });
    }

    if (employee.confirmation_status === 'confirmed') {
      return res.status(400).json({
        error: 'A confirmed employee cannot be placed back on probation through this action.'
      });
    }

    try {
      const update = db.transaction(() => {
        db.prepare(`
          UPDATE users
          SET probation_start_date = ?,
              probation_end_date = ?,
              confirmation_status = 'in_probation'
          WHERE id = ?
        `).run(
          probation_start_date,
          probation_end_date,
          id
        );

        db.prepare(`
          INSERT INTO confirmation_history (
            user_id,
            previous_status,
            new_status,
            notes,
            changed_by
          )
          VALUES (?, ?, 'in_probation', ?, ?)
        `).run(
          id,
          employee.confirmation_status,
          notes || 'Probation period set or updated.',
          req.user.id
        );

        scheduleProbationReminders(id, probation_end_date);
      });

      update();

      notify(
        id,
        'Probation period updated',
        `Your probation period runs from ${probation_start_date} to ${probation_end_date}.`,
        '/profile'
      );

      res.json({
        ok: true,
        probation_start_date,
        probation_end_date,
        confirmation_status: 'in_probation'
      });
    } catch (error) {
      console.error('Probation update error:', error);
      res.status(500).json({ error: 'Could not update probation period.' });
    }
  }
);

// -----------------------------------------------------
// CONFIRM OR EXTEND PROBATION
// -----------------------------------------------------

r.post(
  '/:id/confirmation',
  authRequired,
  allow('hr', 'admin', 'owner'),
  (req, res) => {
    const id = Number(req.params.id);
    const { action, new_end_date, notes } = req.body || {};

    if (!['confirm', 'extend'].includes(action)) {
      return res.status(400).json({
        error: 'Action must be confirm or extend.'
      });
    }

    const employee = db.prepare(`
      SELECT *
      FROM users
      WHERE id = ?
    `).get(id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    if (employee.role !== 'employee') {
      return res.status(400).json({
        error: 'Only employee accounts can be confirmed.'
      });
    }

    if (!employee.probation_start_date || !employee.probation_end_date) {
      return res.status(400).json({
        error: 'This employee does not have a probation period.'
      });
    }

    if (employee.confirmation_status === 'confirmed') {
      return res.status(400).json({
        error: 'This employee has already been confirmed.'
      });
    }

    if (action === 'extend') {
      if (!validDate(new_end_date)) {
        return res.status(400).json({
          error: 'A valid new probation end date is required.'
        });
      }

      if (new_end_date <= employee.probation_end_date) {
        return res.status(400).json({
          error: 'The extended end date must be later than the existing end date.'
        });
      }
    }

    try {
      const update = db.transaction(() => {
        if (action === 'confirm') {
          db.prepare(`
            UPDATE users
            SET confirmation_status = 'confirmed',
                confirmed_at = datetime('now'),
                confirmed_by = ?
            WHERE id = ?
          `).run(req.user.id, id);

          db.prepare(`
            INSERT INTO confirmation_history (
              user_id,
              previous_status,
              new_status,
              notes,
              changed_by
            )
            VALUES (?, ?, 'confirmed', ?, ?)
          `).run(
            id,
            employee.confirmation_status,
            notes || 'Employee confirmed.',
            req.user.id
          );

          db.prepare(`
            UPDATE system_reminders
            SET status = 'cancelled'
            WHERE related_type = 'employee'
              AND related_id = ?
              AND reminder_type IN ('probation_approaching', 'probation_due')
              AND status = 'pending'
          `).run(id);
        } else {
          db.prepare(`
            UPDATE users
            SET probation_end_date = ?,
                confirmation_status = 'in_probation'
            WHERE id = ?
          `).run(new_end_date, id);

          db.prepare(`
            INSERT INTO confirmation_history (
              user_id,
              previous_status,
              new_status,
              notes,
              changed_by
            )
            VALUES (?, ?, 'probation_extended', ?, ?)
          `).run(
            id,
            employee.confirmation_status,
            notes || 'Probation period extended.',
            req.user.id
          );

          scheduleProbationReminders(id, new_end_date);
        }
      });

      update();

      if (action === 'confirm') {
        notify(
          id,
          'Employment confirmed',
          'Congratulations. HR has confirmed your employment.',
          '/profile'
        );

        res.json({
          ok: true,
          confirmation_status: 'confirmed'
        });
      } else {
        notify(
          id,
          'Probation extended',
          `Your probation period has been extended until ${new_end_date}.`,
          '/profile'
        );

        res.json({
          ok: true,
          confirmation_status: 'in_probation',
          probation_end_date: new_end_date
        });
      }
    } catch (error) {
      console.error('Employee confirmation error:', error);
      res.status(500).json({
        error: 'Could not process employee confirmation.'
      });
    }
  }
);

// -----------------------------------------------------
// UPDATE EMPLOYEE DETAILS
// -----------------------------------------------------

r.patch(
  '/:id',
  authRequired,
  allow('owner', 'admin'),
  (req, res) => {
    const id = Number(req.params.id);
    const {
      name,
      phone,
      role,
      department_id,
      status
    } = req.body || {};

    const employee = db.prepare(`
      SELECT *
      FROM users
      WHERE id = ?
    `).get(id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    if (role !== undefined && !ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    if (
      department_id !== undefined &&
      department_id !== null &&
      !db.prepare('SELECT id FROM departments WHERE id = ?').get(Number(department_id))
    ) {
      return res.status(400).json({ error: 'Invalid department.' });
    }

    if (status !== undefined && !['active', 'inactive'].includes(status)) {
      return res.status(400).json({ error: 'Invalid account status.' });
    }

    db.prepare(`
      UPDATE users
      SET name = ?,
          phone = ?,
          role = ?,
          department_id = ?,
          status = ?
      WHERE id = ?
    `).run(
      name ?? employee.name,
      phone ?? employee.phone,
      role ?? employee.role,
      department_id === undefined ? employee.department_id : department_id,
      status ?? employee.status,
      id
    );

    res.json({ ok: true });
  }
);

// -----------------------------------------------------
// RESET PASSWORD
// -----------------------------------------------------

r.post(
  '/:id/reset-password',
  authRequired,
  allow('owner', 'admin'),
  (req, res) => {
    const { password } = req.body || {};

    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const result = db.prepare(`
      UPDATE users
      SET password_hash = ?
      WHERE id = ?
    `).run(
      bcrypt.hashSync(password, 10),
      Number(req.params.id)
    );

    if (!result.changes) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    res.json({ ok: true });
  }
);

// -----------------------------------------------------
// PROFILE AVATAR
// -----------------------------------------------------

r.post(
  '/me/avatar',
  authRequired,
  upload.single('avatar'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const avatarPath = `/uploads/${req.file.filename}`;

    db.prepare(`
      UPDATE users
      SET avatar_path = ?
      WHERE id = ?
    `).run(avatarPath, req.user.id);

    res.json({ avatar_path: avatarPath });
  }
);

export default r;
