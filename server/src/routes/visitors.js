import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow } from '../auth.js';

const r = Router();
r.use(authRequired);

r.post('/', allow('security','admin','owner'), (req, res) => {
  const { name, phone, purpose, host } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name required' });
  const info = db.prepare('INSERT INTO visitors (name,phone,purpose,host,logged_by) VALUES (?,?,?,?,?)')
    .run(name, phone || null, purpose || null, host || null, req.user.id);
  res.status(201).json({ id: info.lastInsertRowid });
});

r.get('/', allow('security','admin','owner','gm','hr'), (_, res) => {
  res.json(db.prepare(`SELECT v.*, u.name as logger FROM visitors v
    LEFT JOIN users u ON u.id=v.logged_by ORDER BY v.time_in DESC LIMIT 200`).all());
});

r.patch('/:id/checkout', allow('security','admin','owner'), (req, res) => {
  db.prepare('UPDATE visitors SET time_out=datetime("now") WHERE id=?').run(+req.params.id);
  res.json({ ok: true });
});

export default r;
