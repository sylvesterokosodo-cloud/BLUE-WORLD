import { Router } from 'express';
import db from '../db.js';
import { authRequired } from '../auth.js';

const r = Router();
r.use(authRequired);

r.get('/stats', (req, res) => {
  const role = req.user.role;
  const stats = {};
  const one = (q, ...a) => Object.values(db.prepare(q).get(...a) || {})[0] || 0;

  if (['owner','admin','gm','hr'].includes(role)) {
    stats.employees = one("SELECT COUNT(*) FROM users WHERE role='employee' AND status='active'");
    stats.departments = one('SELECT COUNT(*) FROM departments');
    stats.pending_applicants = one("SELECT COUNT(*) FROM applicants WHERE status='pending'");
    stats.approved_applicants = one("SELECT COUNT(*) FROM applicants WHERE status='gm_approved'");
    stats.pending_leave = one("SELECT COUNT(*) FROM leave_requests WHERE status='pending'");
    stats.pending_appraisals = one("SELECT COUNT(*) FROM appraisals WHERE status='pending'");
    stats.visitors_today = one("SELECT COUNT(*) FROM visitors WHERE date(time_in)=date('now')");
    stats.present_today = one("SELECT COUNT(*) FROM attendance WHERE date=date('now')");
  } else if (role === 'dept_head') {
    stats.team = one('SELECT COUNT(*) FROM users WHERE department_id=?', req.user.department_id);
    stats.pending_leave = one("SELECT COUNT(*) FROM leave_requests l JOIN users u ON u.id=l.user_id WHERE u.department_id=? AND l.status='pending'", req.user.department_id);
    stats.pending_appraisals = one("SELECT COUNT(*) FROM appraisals a JOIN users u ON u.id=a.user_id WHERE u.department_id=? AND a.status='pending'", req.user.department_id);
  } else if (role === 'security') {
    stats.visitors_today = one("SELECT COUNT(*) FROM visitors WHERE date(time_in)=date('now')");
    stats.on_site = one("SELECT COUNT(*) FROM visitors WHERE time_out IS NULL");
  } else {
    stats.my_leave = one('SELECT COUNT(*) FROM leave_requests WHERE user_id=?', req.user.id);
    stats.my_appraisals = one('SELECT COUNT(*) FROM appraisals WHERE user_id=?', req.user.id);
    stats.present_this_month = one("SELECT COUNT(*) FROM attendance WHERE user_id=? AND date>=date('now','-30 day')", req.user.id);
  }

  stats.recent_notifications = db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 5').all(req.user.id);
  res.json(stats);
});

export default r;
