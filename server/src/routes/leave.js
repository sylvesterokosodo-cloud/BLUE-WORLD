import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';

const r = Router();
r.use(authRequired);

r.post('/', (req, res) => {
  const { type, start_date, end_date, reason } = req.body || {};
  if (!type || !start_date || !end_date) return res.status(400).json({ error: 'Missing fields' });
  const info = db.prepare(
    'INSERT INTO leave_requests (user_id,type,start_date,end_date,reason) VALUES (?,?,?,?,?)'
  ).run(req.user.id, type, start_date, end_date, reason || null);

  const approvers = db.prepare(
    "SELECT id FROM users WHERE role IN ('dept_head','hr','gm','owner') AND status='active'"
  ).all();
  for (const a of approvers) notify(a.id, 'New leave request',
    `${req.user.name} — ${type} (${start_date} → ${end_date})`, '/leave');
  res.status(201).json({ id: info.lastInsertRowid });
});

r.get('/', (req, res) => {
  const role = req.user.role;
  let rows;
  if (['hr','gm','owner','admin'].includes(role)) {
    rows = db.prepare(`SELECT l.*, u.name as employee, d.name as department
      FROM leave_requests l JOIN users u ON u.id=l.user_id
      LEFT JOIN departments d ON d.id=u.department_id
      ORDER BY l.created_at DESC`).all();
  } else if (role === 'dept_head') {
    rows = db.prepare(`SELECT l.*, u.name as employee, d.name as department
      FROM leave_requests l JOIN users u ON u.id=l.user_id
      LEFT JOIN departments d ON d.id=u.department_id
      WHERE u.department_id=? OR u.id=?
      ORDER BY l.created_at DESC`).all(req.user.department_id, req.user.id);
  } else {
    rows = db.prepare('SELECT * FROM leave_requests WHERE user_id=? ORDER BY created_at DESC').all(req.user.id);
  }
  res.json(rows);
});

r.patch('/:id/review', allow('dept_head','hr','gm','owner'), (req, res) => {
  const { decision, notes } = req.body || {};
  if (!['approve','reject'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' });
  const l = db.prepare('SELECT * FROM leave_requests WHERE id=?').get(+req.params.id);
  if (!l) return res.status(404).json({ error: 'Not found' });
  if (l.status !== 'pending') return res.status(400).json({ error: 'Already reviewed' });
  db.prepare('UPDATE leave_requests SET status=?,reviewed_by=?,reviewed_at=datetime("now"),review_notes=? WHERE id=?')
    .run(decision === 'approve' ? 'approved' : 'rejected', req.user.id, notes || null, l.id);
  notify(l.user_id, `Leave ${decision === 'approve' ? 'approved' : 'rejected'}`,
    `${l.type} — ${l.start_date} → ${l.end_date}`, '/leave');
  res.json({ ok: true });
});

export default r;
