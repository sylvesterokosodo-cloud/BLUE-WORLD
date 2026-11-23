import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { sign, authRequired } from '../auth.js';

const r = Router();

r.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if (!u || u.status !== 'active') return res.status(401).json({ error: 'Invalid credentials' });
  if (!bcrypt.compareSync(password, u.password_hash)) return res.status(401).json({ error: 'Invalid credentials' });
  const { password_hash, ...safe } = u;
  res.json({ token: sign(u), user: safe });
});

r.get('/me', authRequired, (req, res) => res.json({ user: req.user }));

r.post('/change-password', authRequired, (req, res) => {
  const { current, next } = req.body || {};
  if (!current || !next || next.length < 6) return res.status(400).json({ error: 'Invalid input' });
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(current, u.password_hash)) return res.status(400).json({ error: 'Current password incorrect' });
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(next, 10), u.id);
  res.json({ ok: true });
});

export default r;
