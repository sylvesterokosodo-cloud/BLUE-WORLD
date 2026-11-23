import { Router } from 'express';
import db from '../db.js';
import { authRequired } from '../auth.js';

const r = Router();
r.use(authRequired);

const today = () => new Date().toISOString().slice(0, 10);

r.post('/check-in', (req, res) => {
  const d = today();
  const existing = db.prepare('SELECT * FROM attendance WHERE user_id=? AND date=?').get(req.user.id, d);
  if (existing) return res.status(400).json({ error: 'Already checked in today' });
  db.prepare('INSERT INTO attendance (user_id,date,check_in) VALUES (?,?,datetime("now"))').run(req.user.id, d);
  res.json({ ok: true });
});

r.post('/check-out', (req, res) => {
  const d = today();
  const row = db.prepare('SELECT * FROM attendance WHERE user_id=? AND date=?').get(req.user.id, d);
  if (!row) return res.status(400).json({ error: 'Not checked in' });
  if (row.check_out) return res.status(400).json({ error: 'Already checked out' });
  db.prepare('UPDATE attendance SET check_out=datetime("now") WHERE id=?').run(row.id);
  res.json({ ok: true });
});

r.get('/', (req, res) => {
  const role = req.user.role;
  let rows;
  if (['hr','gm','owner','admin','dept_head'].includes(role)) {
    rows = db.prepare(`SELECT a.*, u.name as employee FROM attendance a
      JOIN users u ON u.id=a.user_id
      WHERE a.date >= date('now','-30 day')
      ORDER BY a.date DESC, a.check_in DESC`).all();
  } else {
    rows = db.prepare('SELECT * FROM attendance WHERE user_id=? ORDER BY date DESC LIMIT 60').all(req.user.id);
  }
  res.json(rows);
});

r.get('/today', (req, res) => {
  const row = db.prepare('SELECT * FROM attendance WHERE user_id=? AND date=?').get(req.user.id, today());
  res.json(row || null);
});

export default r;
