import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';

const r = Router();
r.use(authRequired);

r.post('/', (req, res) => {
  const { period, self_rating, self_comments } = req.body || {};
  if (!period) return res.status(400).json({ error: 'Period required' });
  const info = db.prepare(
    'INSERT INTO appraisals (user_id,period,self_rating,self_comments) VALUES (?,?,?,?)'
  ).run(req.user.id, period, self_rating || null, self_comments || null);
  const reviewers = db.prepare(
    "SELECT id FROM users WHERE role IN ('dept_head','hr','gm','owner') AND status='active'"
  ).all();
  for (const a of reviewers) notify(a.id, 'New appraisal submitted',
    `${req.user.name} — ${period}`, '/appraisals');
  res.status(201).json({ id: info.lastInsertRowid });
});

r.get('/', (req, res) => {
  const role = req.user.role;
  let rows;
  if (['hr','gm','owner','admin'].includes(role)) {
    rows = db.prepare(`SELECT a.*, u.name as employee FROM appraisals a
      JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC`).all();
  } else if (role === 'dept_head') {
    rows = db.prepare(`SELECT a.*, u.name as employee FROM appraisals a
      JOIN users u ON u.id=a.user_id
      WHERE u.department_id=? OR u.id=? ORDER BY a.created_at DESC`).all(req.user.department_id, req.user.id);
  } else {
    rows = db.prepare('SELECT * FROM appraisals WHERE user_id=? ORDER BY created_at DESC').all(req.user.id);
  }
  res.json(rows);
});

r.patch('/:id/review', allow('dept_head','hr','gm','owner'), (req, res) => {
  const { manager_rating, manager_comments, decision } = req.body || {};
  const a = db.prepare('SELECT * FROM appraisals WHERE id=?').get(+req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  db.prepare(`UPDATE appraisals SET manager_rating=?,manager_comments=?,status='reviewed',
    reviewed_by=?,reviewed_at=datetime("now") WHERE id=?`)
    .run(manager_rating || null, manager_comments || null, req.user.id, a.id);
  notify(a.user_id, 'Appraisal reviewed', `${a.period} — ${manager_rating || 'N/A'}/5`, '/appraisals');
  res.json({ ok: true });
});

export default r;
