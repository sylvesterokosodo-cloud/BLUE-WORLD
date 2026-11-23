import jwt from 'jsonwebtoken';
import db from './db.js';

const SECRET = process.env.JWT_SECRET || 'blueworld-dev-secret';

export const sign = (u) => jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: '7d' });

export function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    const payload = jwt.verify(token, SECRET);
    const user = db.prepare(
      'SELECT id,name,email,role,department_id,phone,avatar_path,status FROM users WHERE id=?'
    ).get(payload.id);
    if (!user || user.status !== 'active') return res.status(401).json({ error: 'Invalid user' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

export const allow = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  next();
};

export const notify = (userId, title, message, link) => {
  db.prepare('INSERT INTO notifications (user_id,title,message,link) VALUES (?,?,?,?)')
    .run(userId, title, message || null, link || null);
};
