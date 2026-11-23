import 'dotenv/config';
import bcrypt from 'bcryptjs';
import db from './src/db.js';

const hash = (p) => bcrypt.hashSync(p, 10);

const ensureUser = (name, email, password, role, department_id = null) => {
  const existing = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (existing) return existing.id;
  const info = db.prepare(
    'INSERT INTO users (name,email,password_hash,role,department_id) VALUES (?,?,?,?,?)'
  ).run(name, email, hash(password), role, department_id);
  return info.lastInsertRowid;
};

const ensureDept = (name, description = null) => {
  const d = db.prepare('SELECT id FROM departments WHERE name=?').get(name);
  if (d) return d.id;
  return db.prepare('INSERT INTO departments (name,description) VALUES (?,?)').run(name, description).lastInsertRowid;
};

const eng = ensureDept('Engineering', 'Software & systems');
const hr = ensureDept('Human Resources', 'People operations');
const fin = ensureDept('Finance', 'Accounts & payroll');
const ops = ensureDept('Operations', 'Company operations');
const sec = ensureDept('Security', 'Gate & visitor management');

ensureUser('Company Owner', 'owner@blueworld.com', 'Owner@123', 'owner');
ensureUser('System Administrator', 'admin@blueworld.com', 'Admin@123', 'admin');
ensureUser('General Manager', 'gm@blueworld.com', 'Gm@12345', 'gm');
ensureUser('HR Officer', 'hr@blueworld.com', 'Hr@12345', 'hr', hr);
const engHead = ensureUser('Engineering Head', 'eng.head@blueworld.com', 'Head@123', 'dept_head', eng);
ensureUser('Security Officer', 'security@blueworld.com', 'Sec@12345', 'security', sec);
ensureUser('Alice Employee', 'emp1@blueworld.com', 'Emp@12345', 'employee', eng);
ensureUser('Bob Employee', 'emp2@blueworld.com', 'Emp@12345', 'employee', eng);

db.prepare('UPDATE departments SET head_id=? WHERE id=?').run(engHead, eng);

console.log(`
───────────────────────────────
BLUE WORLD — SEED COMPLETE
───────────────────────────────
Owner     owner@blueworld.com     / Owner@123
Admin     admin@blueworld.com     / Admin@123
GM        gm@blueworld.com        / Gm@12345
HR        hr@blueworld.com        / Hr@12345
DeptHead  eng.head@blueworld.com  / Head@123
Security  security@blueworld.com  / Sec@12345
Employee  emp1@blueworld.com      / Emp@12345
Employee  emp2@blueworld.com      / Emp@12345
───────────────────────────────
`);
