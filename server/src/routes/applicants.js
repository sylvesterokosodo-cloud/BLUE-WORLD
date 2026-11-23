import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';
import { upload } from '../upload.js';

const r = Router();
r.use(authRequired);

// HR register applicant (photo + CV optional via multipart)
r.post('/', allow('hr','admin','owner'), upload.fields([
  { name: 'photo', maxCount: 1 }, { name: 'cv', maxCount: 1 }
]), (req, res) => {
  const b = req.body || {};
  if (!b.full_name) return res.status(400).json({ error: 'Full name required' });
  const photo = req.files?.photo?.[0]?.filename ? `/uploads/${req.files.photo[0].filename}` : null;
  const cv = req.files?.cv?.[0]?.filename ? `/uploads/${req.files.cv[0].filename}` : null;
  const info = db.prepare(`
    INSERT INTO applicants
    (full_name,email,phone,dob,address,qualification,department_applied,position_applied,photo_path,cv_path)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(
    b.full_name, b.email || null, b.phone || null, b.dob || null, b.address || null,
    b.qualification || null, b.department_applied || null, b.position_applied || null,
    photo, cv
  );

  // Auto-forward to all GMs + Owner
  const reviewers = db.prepare("SELECT id FROM users WHERE role IN ('gm','owner') AND status='active'").all();
  for (const g of reviewers) {
    notify(g.id, 'New applicant awaiting review', `${b.full_name} — ${b.position_applied || 'position'}`, '/applicants');
  }
  res.status(201).json({ id: info.lastInsertRowid });
});

r.get('/', allow('hr','gm','admin','owner'), (req, res) => {
  const { status } = req.query;
  const q = `SELECT a.*, u.name as reviewer_name
             FROM applicants a LEFT JOIN users u ON u.id=a.reviewed_by
             ${status ? 'WHERE a.status=?' : ''}
             ORDER BY a.created_at DESC`;
  const rows = status ? db.prepare(q).all(status) : db.prepare(q).all();
  res.json(rows);
});

r.get('/:id', allow('hr','gm','admin','owner'), (req, res) => {
  const a = db.prepare('SELECT * FROM applicants WHERE id=?').get(+req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  res.json(a);
});

// GM review
r.post('/:id/review', allow('gm','owner'), (req, res) => {
  const { decision, notes } = req.body || {};
  if (!['approve','reject'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' });
  const a = db.prepare('SELECT * FROM applicants WHERE id=?').get(+req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  if (a.status !== 'pending') return res.status(400).json({ error: 'Already reviewed' });
  const status = decision === 'approve' ? 'gm_approved' : 'gm_rejected';
  db.prepare('UPDATE applicants SET status=?,gm_notes=?,reviewed_by=?,reviewed_at=datetime("now") WHERE id=?')
    .run(status, notes || null, req.user.id, a.id);

  // Notify HR pool
  const hrs = db.prepare("SELECT id FROM users WHERE role IN ('hr','admin') AND status='active'").all();
  for (const h of hrs) {
    notify(h.id, `Applicant ${decision === 'approve' ? 'approved' : 'rejected'}`,
      `${a.full_name} (${a.position_applied || ''}) — ${status}`, '/applicants');
  }
  res.json({ ok: true, status });
});

// HR hires → creates employee user with temp password
r.post('/:id/hire', allow('hr','admin','owner'), (req, res) => {
  const a = db.prepare('SELECT * FROM applicants WHERE id=?').get(+req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  if (a.status !== 'gm_approved') return res.status(400).json({ error: 'Applicant must be GM-approved first' });

  const email = (req.body.email || a.email || '').toLowerCase().trim();
  if (!email) return res.status(400).json({ error: 'Email required' });
  if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) return res.status(409).json({ error: 'Email exists' });

  const tempPassword = 'Blue@' + Math.random().toString(36).slice(2, 8);
  const dept = db.prepare('SELECT id FROM departments WHERE name=?').get(a.department_applied);
  const info = db.prepare(`
    INSERT INTO users (name,email,password_hash,role,department_id,phone,avatar_path)
    VALUES (?,?,?,?,?,?,?)
  `).run(a.full_name, email, bcrypt.hashSync(tempPassword,10), 'employee',
        dept?.id || null, a.phone || null, a.photo_path || null);

  db.prepare("UPDATE applicants SET status='hired' WHERE id=?").run(a.id);
  notify(info.lastInsertRowid, 'Welcome to BLUE WORLD',
    `Your employee account has been created. Login: ${email}`, '/profile');

  res.json({ ok: true, user_id: info.lastInsertRowid, temp_password: tempPassword, email });
});

export default r;
