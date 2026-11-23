import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';
import { upload } from '../upload.js';

const r = Router();
const ROLES = ['owner','admin','gm','hr','dept_head','security','employee'];

r.get('/', authRequired, allow('owner','admin','gm','hr'), (req, res) => {
  const rows = db.prepare(`
    SELECT u.id,u.name,u.email,u.role,u.department_id,d.name as department,u.phone,u.avatar_path,u.status,u.created_at
    FROM users u LEFT JOIN departments d ON d.id=u.department_id
    ORDER BY u.created_at DESC
  `).all();
  res.json(rows);
});

r.post('/', authRequired, allow('owner','admin'), (req, res) => {
  const { name,email,password,role,department_id,phone } = req.body || {};
  if (!name||!email||!password||!role) return res.status(400).json({error:'Missing fields'});
  if (!ROLES.includes(role)) return res.status(400).json({error:'Invalid role'});
  if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) return res.status(409).json({error:'Email exists'});
  const info = db.prepare(
    'INSERT INTO users (name,email,password_hash,role,department_id,phone) VALUES (?,?,?,?,?,?)'
  ).run(name,email,bcrypt.hashSync(password,10),role,department_id||null,phone||null);
  notify(info.lastInsertRowid, 'Welcome to BLUE WORLD', 'Your account has been created.', '/profile');
  res.status(201).json({ id: info.lastInsertRowid });
});

r.patch('/:id', authRequired, allow('owner','admin'), (req, res) => {
  const id = +req.params.id;
  const { name,phone,role,department_id,status } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u) return res.status(404).json({error:'Not found'});
  db.prepare(`UPDATE users SET name=?,phone=?,role=?,department_id=?,status=? WHERE id=?`).run(
    name ?? u.name, phone ?? u.phone, role ?? u.role,
    department_id ?? u.department_id, status ?? u.status, id
  );
  res.json({ ok: true });
});

r.post('/:id/reset-password', authRequired, allow('owner','admin'), (req, res) => {
  const { password } = req.body || {};
  if (!password || password.length < 6) return res.status(400).json({error:'Password too short'});
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(password,10), +req.params.id);
  res.json({ ok: true });
});

r.post('/me/avatar', authRequired, upload.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).json({error:'No file'});
  const p = `/uploads/${req.file.filename}`;
  db.prepare('UPDATE users SET avatar_path=? WHERE id=?').run(p, req.user.id);
  res.json({ avatar_path: p });
});

export default r;
