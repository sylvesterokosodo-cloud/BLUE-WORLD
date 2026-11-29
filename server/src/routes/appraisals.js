
import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';

const r = Router();
r.use(authRequired);

function getDepartmentHead(departmentId) {
  return db.prepare(`
    SELECT u.id
    FROM departments d
    JOIN users u ON u.id = d.head_id
    WHERE d.id = ?
      AND u.role = 'dept_head'
      AND u.status = 'active'
      AND u.department_id = d.id
  `).get(departmentId);
}

function isDepartmentHead(user, departmentId) {
  const head = getDepartmentHead(departmentId);
  return Boolean(
    head &&
    Number(head.id) === Number(user.id) &&
    Number(user.department_id) === Number(departmentId)
  );
}

function validRating(value) {
  return Number.isInteger(Number(value)) &&
    Number(value) >= 1 &&
    Number(value) <= 5;
}

function calculateWeightedRating(scores, criteria) {
  const criteriaMap = new Map(criteria.map(item => [Number(item.id), item]));
  let totalWeight = 0;
  let totalScore = 0;

  for (const score of scores) {
    const criterion = criteriaMap.get(Number(score.criteria_id));
    if (!criterion) continue;

    totalWeight += Number(criterion.weight);
    totalScore += Number(score.manager_rating) * Number(criterion.weight);
  }

  return totalWeight ? Math.round((totalScore / totalWeight) * 100) / 100 : null;
}

// -----------------------------------------------------
// APPRAISAL CRITERIA
// -----------------------------------------------------

// List criteria available to the user's department.
r.get('/criteria', (req, res) => {
  const role = req.user.role;

  let rows;

  if (['hr', 'admin', 'owner'].includes(role)) {
    rows = db.prepare(`
      SELECT c.*, d.name AS department,
             u.name AS created_by_name
      FROM appraisal_criteria c
      LEFT JOIN departments d ON d.id = c.department_id
      LEFT JOIN users u ON u.id = c.created_by
      ORDER BY d.name, c.title
    `).all();
  } else {
    if (!req.user.department_id) {
      return res.status(400).json({ error: 'Your account has no department assigned.' });
    }

    rows = db.prepare(`
      SELECT c.*, d.name AS department,
             u.name AS created_by_name
      FROM appraisal_criteria c
      LEFT JOIN departments d ON d.id = c.department_id
      LEFT JOIN users u ON u.id = c.created_by
      WHERE c.department_id = ?
        AND c.active = 1
      ORDER BY c.title
    `).all(req.user.department_id);
  }

  res.json(rows);
});

// Department Head creates a criterion for their own department.
r.post('/criteria', allow('dept_head'), (req, res) => {
  const { title, description, weight } = req.body || {};

  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Criterion title is required.' });
  }

  if (!req.user.department_id || !isDepartmentHead(req.user, req.user.department_id)) {
    return res.status(403).json({ error: 'Only your department head can manage its appraisal criteria.' });
  }

  const criterionWeight = weight === undefined ? 1 : Number(weight);

  if (!Number.isFinite(criterionWeight) || criterionWeight <= 0) {
    return res.status(400).json({ error: 'Criterion weight must be greater than zero.' });
  }

  try {
    const result = db.prepare(`
      INSERT INTO appraisal_criteria (
        department_id, title, description, weight, active, created_by
      )
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(
      req.user.department_id,
      String(title).trim(),
      description || null,
      criterionWeight,
      req.user.id
    );

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      message: 'Appraisal criterion created.'
    });
  } catch (error) {
    console.error('Create appraisal criterion error:', error);
    res.status(500).json({ error: 'Could not create appraisal criterion.' });
  }
});

// Department Head edits or deactivates a criterion in their department.
r.patch('/criteria/:id', allow('dept_head'), (req, res) => {
  const criterion = db.prepare(`
    SELECT *
    FROM appraisal_criteria
    WHERE id = ?
  `).get(Number(req.params.id));

  if (!criterion) {
    return res.status(404).json({ error: 'Criterion not found.' });
  }

  if (
    !req.user.department_id ||
    Number(criterion.department_id) !== Number(req.user.department_id) ||
    !isDepartmentHead(req.user, criterion.department_id)
  ) {
    return res.status(403).json({ error: 'You cannot edit this department criterion.' });
  }

  const { title, description, weight, active } = req.body || {};

  const nextTitle = title === undefined ? criterion.title : String(title).trim();
  const nextDescription = description === undefined ? criterion.description : description;
  const nextWeight = weight === undefined ? Number(criterion.weight) : Number(weight);
  const nextActive = active === undefined ? Number(criterion.active) : (active ? 1 : 0);

  if (!nextTitle) {
    return res.status(400).json({ error: 'Criterion title cannot be empty.' });
  }

  if (!Number.isFinite(nextWeight) || nextWeight <= 0) {
    return res.status(400).json({ error: 'Criterion weight must be greater than zero.' });
  }

  db.prepare(`
    UPDATE appraisal_criteria
    SET title = ?, description = ?, weight = ?, active = ?
    WHERE id = ?
  `).run(nextTitle, nextDescription || null, nextWeight, nextActive, criterion.id);

  res.json({ ok: true });
});

// -----------------------------------------------------
// EMPLOYEE SELF-ASSESSMENT
// -----------------------------------------------------

r.post('/', (req, res) => {
  const { period, self_rating, self_comments, scores } = req.body || {};

  if (!period || !String(period).trim()) {
    return res.status(400).json({ error: 'Appraisal period is required.' });
  }

  const employee = db.prepare(`
    SELECT id, name, department_id
    FROM users
    WHERE id = ? AND status = 'active'
  `).get(req.user.id);

  if (!employee) {
    return res.status(400).json({ error: 'Active employee account not found.' });
  }

  if (!employee.department_id) {
    return res.status(400).json({ error: 'You must be assigned to a department.' });
  }

  const head = getDepartmentHead(employee.department_id);

  if (!head) {
    return res.status(400).json({
      error: 'Your department does not have an active Department Head assigned.'
    });
  }

  const existing = db.prepare(`
    SELECT id
    FROM appraisals
    WHERE user_id = ? AND period = ?
  `).get(employee.id, String(period).trim());

  if (existing) {
    return res.status(409).json({
      error: 'You already have an appraisal for this period.'
    });
  }

  const criteria = db.prepare(`
    SELECT id, weight
    FROM appraisal_criteria
    WHERE department_id = ? AND active = 1
    ORDER BY id
  `).all(employee.department_id);

  let submittedScores = [];

  if (criteria.length) {
    if (!Array.isArray(scores) || scores.length !== criteria.length) {
      return res.status(400).json({
        error: 'Complete the self-assessment for every active appraisal criterion.',
        criteria_required: criteria.length
      });
    }

    const scoreMap = new Map();

    for (const score of scores) {
      const criterionId = Number(score.criteria_id);

      if (
        !criteria.some(item => Number(item.id) === criterionId) ||
        !validRating(score.employee_rating) ||
        scoreMap.has(criterionId)
      ) {
        return res.status(400).json({
          error: 'One or more appraisal scores are invalid.'
        });
      }

      scoreMap.set(criterionId, score);
    }

    if (scoreMap.size !== criteria.length) {
      return res.status(400).json({
        error: 'Every active appraisal criterion must be assessed.'
      });
    }

    submittedScores = [...scoreMap.values()];
  } else if (self_rating !== undefined && self_rating !== null && !validRating(self_rating)) {
    return res.status(400).json({ error: 'Self-rating must be between 1 and 5.' });
  }

  try {
    const create = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO appraisals (
          user_id, period, self_rating, self_comments,
          status, current_stage
        )
        VALUES (?, ?, ?, ?, 'pending', 'department_head')
      `).run(
        employee.id,
        String(period).trim(),
        self_rating || null,
        self_comments || null
      );

      const appraisalId = Number(result.lastInsertRowid);

      const insertScore = db.prepare(`
        INSERT INTO appraisal_scores (
          appraisal_id,
          criteria_id,
          employee_rating,
          employee_comment
        )
        VALUES (?, ?, ?, ?)
      `);

      for (const score of submittedScores) {
        insertScore.run(
          appraisalId,
          Number(score.criteria_id),
          Number(score.employee_rating),
          score.employee_comment || null
        );
      }

      notify(
        head.id,
        'Appraisal awaiting department review',
        `${employee.name} submitted a self-assessment for ${period}.`,
        '/appraisals'
      );

      return appraisalId;
    });

    const id = create();

    res.status(201).json({
      id,
      status: 'pending',
      current_stage: 'department_head',
      message: 'Self-assessment submitted to your Department Head.'
    });
  } catch (error) {
    console.error('Submit appraisal error:', error);
    res.status(500).json({ error: 'Could not submit appraisal.' });
  }
});

// -----------------------------------------------------
// LIST APPRAISALS
// -----------------------------------------------------

r.get('/', (req, res) => {
  const role = req.user.role;

  let rows;

  if (['hr', 'admin', 'owner'].includes(role)) {
    rows = db.prepare(`
      SELECT
        a.*,
        u.name AS employee,
        u.department_id,
        d.name AS department
      FROM appraisals a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      ORDER BY a.created_at DESC
    `).all();
  } else if (role === 'dept_head') {
    rows = db.prepare(`
      SELECT
        a.*,
        u.name AS employee,
        u.department_id,
        d.name AS department
      FROM appraisals a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.department_id = ? OR u.id = ?
      ORDER BY a.created_at DESC
    `).all(req.user.department_id, req.user.id);
  } else {
    rows = db.prepare(`
      SELECT *
      FROM appraisals
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id);
  }

  const scoreQuery = db.prepare(`
    SELECT
      s.*,
      c.title AS criterion,
      c.description AS criterion_description,
      c.weight
    FROM appraisal_scores s
    JOIN appraisal_criteria c ON c.id = s.criteria_id
    WHERE s.appraisal_id = ?
    ORDER BY c.id
  `);

  res.json(rows.map(row => ({
    ...row,
    scores: scoreQuery.all(row.id)
  })));
});

// -----------------------------------------------------
// DEPARTMENT HEAD REVIEW AND HR FINAL APPROVAL
// -----------------------------------------------------

r.patch('/:id/review', allow('dept_head', 'hr'), (req, res) => {
  const appraisal = db.prepare(`
    SELECT
      a.*,
      u.name AS employee,
      u.department_id
    FROM appraisals a
    JOIN users u ON u.id = a.user_id
    WHERE a.id = ?
  `).get(Number(req.params.id));

  if (!appraisal) {
    return res.status(404).json({ error: 'Appraisal not found.' });
  }

  const { manager_rating, manager_comments, scores, decision, final_rating, notes } = req.body || {};

  try {
    // Department Head's assessment.
    if (appraisal.current_stage === 'department_head') {
      if (req.user.role !== 'dept_head') {
        return res.status(403).json({
          error: 'Only the employee’s Department Head can perform this assessment.'
        });
      }

      if (!isDepartmentHead(req.user, appraisal.department_id)) {
        return res.status(403).json({
          error: 'You are not the assigned Department Head for this employee.'
        });
      }

      if (appraisal.status !== 'pending') {
        return res.status(400).json({ error: 'This appraisal is not awaiting department review.' });
      }

      const criteria = db.prepare(`
        SELECT id, weight
        FROM appraisal_criteria
        WHERE department_id = ? AND active = 1
        ORDER BY id
      `).all(appraisal.department_id);

      let managerScoreList = [];
      let aggregateRating = null;

      if (criteria.length) {
        if (!Array.isArray(scores) || scores.length !== criteria.length) {
          return res.status(400).json({
            error: 'Complete the manager assessment for every active criterion.',
            criteria_required: criteria.length
          });
        }

        const scoreMap = new Map();

        for (const score of scores) {
          const criterionId = Number(score.criteria_id);

          if (
            !criteria.some(item => Number(item.id) === criterionId) ||
            !validRating(score.manager_rating) ||
            scoreMap.has(criterionId)
          ) {
            return res.status(400).json({
              error: 'One or more manager assessment scores are invalid.'
            });
          }

          scoreMap.set(criterionId, score);
        }

        if (scoreMap.size !== criteria.length) {
          return res.status(400).json({
            error: 'Every active criterion must receive a manager assessment.'
          });
        }

        managerScoreList = [...scoreMap.values()];

        aggregateRating = calculateWeightedRating(
          managerScoreList,
          criteria
        );
      } else {
        if (!validRating(manager_rating)) {
          return res.status(400).json({
            error: 'Manager rating must be between 1 and 5.'
          });
        }

        aggregateRating = Number(manager_rating);
      }

      const review = db.transaction(() => {
        const updateScore = db.prepare(`
          UPDATE appraisal_scores
          SET manager_rating = ?, manager_comment = ?
          WHERE appraisal_id = ? AND criteria_id = ?
        `);

        for (const score of managerScoreList) {
          updateScore.run(
            Number(score.manager_rating),
            score.manager_comment || null,
            appraisal.id,
            Number(score.criteria_id)
          );
        }

        db.prepare(`
          UPDATE appraisals
          SET manager_rating = ?,
              manager_comments = ?,
              status = 'hr_review',
              current_stage = 'hr'
          WHERE id = ?
        `).run(
          aggregateRating,
          manager_comments || null,
          appraisal.id
        );

        const hrUsers = db.prepare(`
          SELECT id FROM users
          WHERE role = 'hr' AND status = 'active'
        `).all();

        for (const hr of hrUsers) {
          notify(
            hr.id,
            'Appraisal awaiting HR approval',
            `${appraisal.employee}'s ${appraisal.period} appraisal has been assessed by the Department Head.`,
            '/appraisals'
          );
        }

        notify(
          appraisal.user_id,
          'Department appraisal completed',
          `Your ${appraisal.period} appraisal has moved to HR for final review.`,
          '/appraisals'
        );
      });

      review();

      return res.json({
        ok: true,
        status: 'hr_review',
        current_stage: 'hr',
        manager_rating: aggregateRating
      });
    }

    // HR final decision.
    if (appraisal.current_stage === 'hr') {
      if (req.user.role !== 'hr') {
        return res.status(403).json({
          error: 'Only HR can give final appraisal approval.'
        });
      }

      if (appraisal.status !== 'hr_review') {
        return res.status(400).json({ error: 'This appraisal is not awaiting HR approval.' });
      }

      if (!['approve', 'reject'].includes(decision)) {
        return res.status(400).json({
          error: 'HR must provide an approve or reject decision.'
        });
      }

      if (
        final_rating !== undefined &&
        final_rating !== null &&
        (!Number.isFinite(Number(final_rating)) ||
          Number(final_rating) < 1 ||
          Number(final_rating) > 5)
      ) {
        return res.status(400).json({
          error: 'Final rating must be between 1 and 5.'
        });
      }

      const finalScore = final_rating === undefined || final_rating === null
        ? appraisal.manager_rating
        : Number(final_rating);

      const finalise = db.transaction(() => {
        db.prepare(`
          UPDATE appraisals
          SET status = ?,
              current_stage = ?,
              final_rating = ?,
              hr_reviewed_by = ?,
              hr_reviewed_at = datetime('now'),
              hr_review_notes = ?,
              reviewed_by = ?,
              reviewed_at = datetime('now')
          WHERE id = ?
        `).run(
          decision === 'approve' ? 'approved' : 'rejected',
          decision === 'approve' ? 'approved' : 'rejected',
          decision === 'approve' ? finalScore : null,
          req.user.id,
          notes || null,
          req.user.id,
          appraisal.id
        );

        notify(
          appraisal.user_id,
          decision === 'approve' ? 'Appraisal approved' : 'Appraisal rejected',
          decision === 'approve'
            ? `HR has approved your ${appraisal.period} appraisal. Final rating: ${finalScore}/5.`
            : `HR has rejected your ${appraisal.period} appraisal.${notes ? ` Notes: ${notes}` : ''}`,
          '/appraisals'
        );
      });

      finalise();

      return res.json({
        ok: true,
        status: decision === 'approve' ? 'approved' : 'rejected',
        final_rating: decision === 'approve' ? finalScore : null
      });
    }

    return res.status(400).json({
      error: 'This appraisal is not awaiting review.'
    });
  } catch (error) {
    console.error('Appraisal review error:', error);
    return res.status(500).json({
      error: 'Could not process appraisal review.'
    });
  }
});

export default r;
