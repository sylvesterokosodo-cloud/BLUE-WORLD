
import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow } from '../auth.js';

const r = Router();
r.use(authRequired);

function validateHead(headId, departmentId) {
  if (headId === null || headId === undefined || headId === '') {
    return null;
  }

  const id = Number(headId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Select a valid Department Head.');
  }

  const head = db.prepare(`
    SELECT id, role, status
    FROM users
    WHERE id = ?
  `).get(id);

  if (!head || head.role !== 'dept_head' || head.status !== 'active') {
    throw new Error(
      'The selected person must have an active Department Head account.'
    );
  }

  const otherDepartment = db.prepare(`
    SELECT id, name
    FROM departments
    WHERE head_id = ? AND id != ?
  `).get(id, Number(departmentId));

  if (otherDepartment) {
    throw new Error(
      `This person already leads ${otherDepartment.name}. Each Department Head can lead only one department.`
    );
  }

  return id;
}

r.get('/', (_, res) => {
  res.json(db.prepare(`
    SELECT
      d.*,
      u.name AS head_name,
      u.email AS head_email,
      u.status AS head_status,
      (
        SELECT COUNT(*)
        FROM users x
        WHERE x.department_id = d.id
      ) AS member_count
    FROM departments d
    LEFT JOIN users u ON u.id = d.head_id
    ORDER BY d.name
  `).all());
});

r.post('/', allow('owner', 'admin'), (req, res) => {
  const { name, description, head_id } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({
      error: 'Department name is required.'
    });
  }

  try {
    const create = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO departments (name, description, head_id)
        VALUES (?, ?, NULL)
      `).run(String(name).trim(), description || null);

      const departmentId = Number(info.lastInsertRowid);
      const selectedHeadId = validateHead(head_id, departmentId);

      if (selectedHeadId) {
        db.prepare(`
          UPDATE departments
          SET head_id = ?
          WHERE id = ?
        `).run(selectedHeadId, departmentId);

        db.prepare(`
          UPDATE users
          SET department_id = ?
          WHERE id = ?
        `).run(departmentId, selectedHeadId);
      }

      return departmentId;
    });

    res.status(201).json({ id: create() });
  } catch (error) {
    const duplicate = /UNIQUE constraint/.test(error.message);

    res.status(duplicate ? 409 : 400).json({
      error: duplicate
        ? 'A department with this name already exists.'
        : error.message || 'Unable to create department.'
    });
  }
});

r.patch('/:id', allow('owner', 'admin'), (req, res) => {
  const id = Number(req.params.id);

  const department = db.prepare(`
    SELECT *
    FROM departments
    WHERE id = ?
  `).get(id);

  if (!department) {
    return res.status(404).json({
      error: 'Department not found.'
    });
  }

  const { name, description, head_id } = req.body || {};

  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({
      error: 'Department name cannot be empty.'
    });
  }

  try {
    const update = db.transaction(() => {
      const nextHeadId = head_id === undefined
        ? department.head_id
        : validateHead(head_id, id);

      db.prepare(`
        UPDATE departments
        SET name = ?, description = ?, head_id = ?
        WHERE id = ?
      `).run(
        name === undefined ? department.name : String(name).trim(),
        description === undefined ? department.description : description,
        nextHeadId,
        id
      );

      if (nextHeadId) {
        db.prepare(`
          UPDATE users
          SET department_id = ?
          WHERE id = ?
        `).run(id, nextHeadId);
      }
    });

    update();
    res.json({ ok: true });
  } catch (error) {
    const duplicate = /UNIQUE constraint/.test(error.message);

    res.status(duplicate ? 409 : 400).json({
      error: duplicate
        ? 'A department with this name already exists.'
        : error.message || 'Unable to update department.'
    });
  }
});

r.delete('/:id', allow('owner', 'admin'), (req, res) => {
  const result = db.prepare(`
    DELETE FROM departments
    WHERE id = ?
  `).run(Number(req.params.id));

  if (!result.changes) {
    return res.status(404).json({
      error: 'Department not found.'
    });
  }

  res.json({ ok: true });
});

export default r;
