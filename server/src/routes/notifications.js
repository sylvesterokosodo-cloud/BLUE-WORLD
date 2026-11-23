import { Router } from 'express';
import db from '../db.js';
import { authRequired } from '../auth.js';

const r = Router();
r.use(authRequired);

r.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100').all(req.user.id));
});

r.patch('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET read=1 WHERE user_id=?').run(req.user.id);
  res.json({ ok: true });
});

r.patch('/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET read=1 WHERE id=? AND user_id=?').run(+req.params.id, req.user.id);
  res.json({ ok: true });
});

export default r;
