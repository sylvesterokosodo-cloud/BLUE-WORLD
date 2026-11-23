import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow } from '../auth.js';

const r = Router();
r.use(authRequired);

r.get('/', (_, res) => {
  res.json(db.prepare(`
    SELECT d.*, u.name as head_name,
      (SELECT COUNT(*) FROM users x WHERE x.department_id=d.id) as member_count
    FROM departments d LEFT JOIN users u ON u.id=d.head_id
    ORDER BY d.name
  `).all());
});

r.post('/', allow('owner','admin'), (req, res) => {
  const { name, description, head_id } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name required' });
  const info = db.prepare('INSERT INTO departments (name,description,head_id) VALUES (?,?,?)')
    .run(name, description || null, head_id || null);
  res.status(201).json({ id: info.lastInsertRowid });
});

r.patch('/:id', allow('owner','admin'), (req, res) => {
  const d = db.prepare('SELECT * FROM departments WHERE id=?').get(+req.params.id);
  if (!d) return res.status(404).json({ error: 'Not found' });
  const { name, description, head_id } = req.body || {};
  db.prepare('UPDATE departments SET name=?,description=?,head_id=? WHERE id=?').run(
    name ?? d.name, description ?? d.description, head_id ?? d.head_id, d.id
  );
  res.json({ ok: true });
});

r.delete('/:id', allow('owner','admin'), (req, res) => {
  db.prepare('DELETE FROM departments WHERE id=?').run(+req.params.id);
  res.json({ ok: true });
});

export default r;
