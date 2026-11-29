
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';
import { upload } from '../upload.js';

const r = Router();
r.use(authRequired);

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

// HR registers an applicant.
r.post(
  '/',
  allow('hr', 'admin', 'owner'),
  upload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'cv', maxCount: 1 }
  ]),
  (req, res) => {
    const b = req.body || {};

    if (!b.full_name || !String(b.full_name).trim()) {
      return res.status(400).json({ error: 'Full name is required.' });
    }

    const photo = req.files?.photo?.[0]?.filename
      ? `/uploads/${req.files.photo[0].filename}`
      : null;

    const cv = req.files?.cv?.[0]?.filename
      ? `/uploads/${req.files.cv[0].filename}`
      : null;

    try {
      const info = db.prepare(`
        INSERT INTO applicants (
          full_name, email, phone, dob, address, qualification,
          department_applied, position_applied, photo_path, cv_path
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(b.full_name).trim(),
        b.email?.trim().toLowerCase() || null,
        b.phone || null,
        b.dob || null,
        b.address || null,
        b.qualification || null,
        b.department_applied || null,
        b.position_applied || null,
        photo,
        cv
      );

      const reviewers = db.prepare(`
        SELECT id
        FROM users
        WHERE role IN ('gm', 'owner')
          AND status = 'active'
      `).all();

      for (const reviewer of reviewers) {
        notify(
          reviewer.id,
          'New applicant awaiting review',
          `${b.full_name} — ${b.position_applied || 'Position'}`,
          '/applicants'
        );
      }

      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch (error) {
      console.error('Applicant registration error:', error);
      res.status(500).json({ error: 'Could not register applicant.' });
    }
  }
);

// HR, GM, admin and owner can view applicants.
r.get('/', allow('hr', 'gm', 'admin', 'owner'), (req, res) => {
  const { status } = req.query;

  const query = `
    SELECT a.*, u.name AS reviewer_name
    FROM applicants a
    LEFT JOIN users u ON u.id = a.reviewed_by
    ${status ? 'WHERE a.status = ?' : ''}
    ORDER BY a.created_at DESC
  `;

  const rows = status
    ? db.prepare(query).all(status)
    : db.prepare(query).all();

  res.json(rows);
});

// View one applicant.
r.get('/:id', allow('hr', 'gm', 'admin', 'owner'), (req, res) => {
  const applicant = db.prepare(`
    SELECT a.*, u.name AS reviewer_name
    FROM applicants a
    LEFT JOIN users u ON u.id = a.reviewed_by
    WHERE a.id = ?
  `).get(Number(req.params.id));

  if (!applicant) {
    return res.status(404).json({ error: 'Applicant not found.' });
  }

  res.json(applicant);
});

// GM or owner approves or rejects an applicant.
r.post('/:id/review', allow('gm', 'owner'), (req, res) => {
  const { decision, notes } = req.body || {};

  if (!['approve', 'reject'].includes(decision)) {
    return res.status(400).json({ error: 'Invalid decision.' });
  }

  const applicant = db.prepare(`
    SELECT *
    FROM applicants
    WHERE id = ?
  `).get(Number(req.params.id));

  if (!applicant) {
    return res.status(404).json({ error: 'Applicant not found.' });
  }

  if (applicant.status !== 'pending') {
    return res.status(400).json({ error: 'This applicant has already been reviewed.' });
  }

  const status = decision === 'approve' ? 'gm_approved' : 'gm_rejected';

  try {
    db.prepare(`
      UPDATE applicants
      SET status = ?,
          gm_notes = ?,
          reviewed_by = ?,
          reviewed_at = datetime('now')
      WHERE id = ?
    `).run(status, notes || null, req.user.id, applicant.id);

    const hrs = db.prepare(`
      SELECT id
      FROM users
      WHERE role IN ('hr', 'admin')
        AND status = 'active'
    `).all();

    for (const hr of hrs) {
      notify(
        hr.id,
        decision === 'approve' ? 'Applicant approved' : 'Applicant rejected',
        `${applicant.full_name} (${applicant.position_applied || 'Position'}) — ${status}`,
        '/applicants'
      );
    }

    res.json({ ok: true, status });
  } catch (error) {
    console.error('Applicant review error:', error);
    res.status(500).json({ error: 'Could not review applicant.' });
  }
});

// HR hires an approved applicant and sets their probation period.
r.post('/:id/hire', allow('hr', 'admin', 'owner'), (req, res) => {
  const applicant = db.prepare(`
    SELECT *
    FROM applicants
    WHERE id = ?
  `).get(Number(req.params.id));

  if (!applicant) {
    return res.status(404).json({ error: 'Applicant not found.' });
  }

  if (applicant.status !== 'gm_approved') {
    return res.status(400).json({
      error: 'The applicant must be approved by the General Manager before hiring.'
    });
  }

  const {
    email: suppliedEmail,
    probation_start_date,
    probation_end_date
  } = req.body || {};

  const email = String(suppliedEmail || applicant.email || '')
    .trim()
    .toLowerCase();

  if (!email) {
    return res.status(400).json({ error: 'Employee email is required.' });
  }

  if (!validDate(probation_start_date) || !validDate(probation_end_date)) {
    return res.status(400).json({
      error: 'Valid probation start and end dates are required in YYYY-MM-DD format.'
    });
  }

  if (probation_end_date <= probation_start_date) {
    return res.status(400).json({
      error: 'Probation end date must be later than the start date.'
    });
  }

  const existingUser = db.prepare(`
    SELECT id
    FROM users
    WHERE email = ?
  `).get(email);

  if (existingUser) {
    return res.status(409).json({
      error: 'An account with this email already exists.'
    });
  }

  let department = null;

  if (applicant.department_applied) {
    department = db.prepare(`
      SELECT id
      FROM departments
      WHERE name = ?
    `).get(applicant.department_applied.trim());
  }

  if (!department) {
    return res.status(400).json({
      error: 'The applicant must have a valid existing department before hiring. Check the department applied for.'
    });
  }

  const temporaryPassword = `BW@${randomBytes(9).toString('base64url')}`;
  const passwordHash = bcrypt.hashSync(temporaryPassword, 12);

  try {
    const hire = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO users (
          name,
          email,
          password_hash,
          role,
          department_id,
          phone,
          avatar_path,
          status,
          probation_start_date,
          probation_end_date,
          confirmation_status,
          employment_status
        )
        VALUES (?, ?, ?, 'employee', ?, ?, ?, 'active', ?, ?, 'in_probation', 'active')
      `).run(
        applicant.full_name,
        email,
        passwordHash,
        department.id,
        applicant.phone || null,
        applicant.photo_path || null,
        probation_start_date,
        probation_end_date
      );

      const userId = Number(info.lastInsertRowid);

      db.prepare(`
        UPDATE applicants
        SET status = 'hired'
        WHERE id = ?
      `).run(applicant.id);

      return userId;
    });

    const userId = hire();

    notify(
      userId,
      'Welcome to BLUE WORLD',
      `Your employee account has been created. Your probation period runs from ${probation_start_date} to ${probation_end_date}.`,
      '/profile'
    );

    const hrUsers = db.prepare(`
      SELECT id
      FROM users
      WHERE role = 'hr'
        AND status = 'active'
    `).all();

    for (const hr of hrUsers) {
      notify(
        hr.id,
        'New employee hired',
        `${applicant.full_name} has been onboarded and placed on probation until ${probation_end_date}.`,
        '/employees'
      );
    }

    res.json({
      ok: true,
      user_id: userId,
      email,
      temp_password: temporaryPassword,
      probation_start_date,
      probation_end_date,
      confirmation_status: 'in_probation'
    });
  } catch (error) {
    console.error('Applicant hiring error:', error);

    if (String(error.message).includes('UNIQUE constraint failed')) {
      return res.status(409).json({
        error: 'An account with this email already exists.'
      });
    }

    res.status(500).json({ error: 'Could not complete employee onboarding.' });
  }
});

export default r;
