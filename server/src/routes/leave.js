
import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';

const r = Router();
r.use(authRequired);

const stages = ['department_head', 'hr', 'gm'];

function getStageApprovers(stage, departmentId) {
  if (stage === 'department_head') {
    const head = db.prepare(`
      SELECT u.id
      FROM departments d
      JOIN users u ON u.id = d.head_id
      WHERE d.id = ?
        AND u.role = 'dept_head'
        AND u.status = 'active'
        AND u.department_id = d.id
    `).get(departmentId);

    return head ? [head] : [];
  }

  const role = stage === 'hr' ? 'hr' : 'gm';

  return db.prepare(`
    SELECT id
    FROM users
    WHERE role = ? AND status = 'active'
  `).all(role);
}

function canReviewStage(user, stage, employeeDepartmentId) {
  if (stage === 'department_head') {
    if (user.role !== 'dept_head') return false;

    const department = db.prepare(`
      SELECT head_id
      FROM departments
      WHERE id = ?
    `).get(employeeDepartmentId);

    return Boolean(
      department &&
      Number(department.head_id) === Number(user.id) &&
      Number(user.department_id) === Number(employeeDepartmentId)
    );
  }

  if (stage === 'hr') return user.role === 'hr';
  if (stage === 'gm') return user.role === 'gm';

  return false;
}

function notifyStageApprovers(stage, departmentId, employeeName, leaveType, leaveId) {
  const approvers = getStageApprovers(stage, departmentId);

  const titles = {
    department_head: 'Leave request awaiting your approval',
    hr: 'Leave request awaiting HR review',
    gm: 'Leave request awaiting General Manager approval'
  };

  for (const approver of approvers) {
    notify(
      approver.id,
      titles[stage],
      `${employeeName} submitted a ${leaveType} request.`,
      '/leave'
    );
  }

  return approvers;
}

// Employee submits a leave request.
r.post('/', (req, res) => {
  const { type, start_date, end_date, reason } = req.body || {};

  if (!type || !start_date || !end_date) {
    return res.status(400).json({ error: 'Missing required fields.' });
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start_date) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end_date) ||
    start_date > end_date
  ) {
    return res.status(400).json({ error: 'Invalid leave dates.' });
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
    return res.status(400).json({
      error: 'You must be assigned to a department before requesting leave.'
    });
  }

  const approvers = getStageApprovers(
    'department_head',
    employee.department_id
  );

  if (!approvers.length) {
    return res.status(400).json({
      error: 'Your department does not have an active Department Head assigned.'
    });
  }

  const createRequest = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO leave_requests (
        user_id,
        type,
        start_date,
        end_date,
        reason,
        status,
        current_stage
      )
      VALUES (?, ?, ?, ?, ?, 'pending', 'department_head')
    `).run(
      employee.id,
      type,
      start_date,
      end_date,
      reason || null
    );

    const leaveId = Number(result.lastInsertRowid);

    db.prepare(`
      INSERT INTO leave_approvals (
        leave_request_id,
        stage,
        approver_id,
        decision
      )
      VALUES (?, 'department_head', ?, 'pending')
    `).run(leaveId, approvers[0].id);

    for (const approver of approvers) {
      notify(
        approver.id,
        'New leave request',
        `${employee.name} submitted a ${type} request (${start_date} to ${end_date}).`,
        '/leave'
      );
    }

    return leaveId;
  });

  try {
    const id = createRequest();
    return res.status(201).json({
      id,
      status: 'pending',
      current_stage: 'department_head',
      message: 'Leave request submitted to your Department Head.'
    });
  } catch (error) {
    console.error('Leave submission error:', error);
    return res.status(500).json({ error: 'Could not submit leave request.' });
  }
});

// List leave requests according to the user's role.
r.get('/', (req, res) => {
  const role = req.user.role;

  let rows;

  if (['hr', 'gm', 'owner', 'admin'].includes(role)) {
    rows = db.prepare(`
      SELECT
        l.*,
        u.name AS employee,
        u.department_id,
        d.name AS department
      FROM leave_requests l
      JOIN users u ON u.id = l.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      ORDER BY l.created_at DESC
    `).all();
  } else if (role === 'dept_head') {
    rows = db.prepare(`
      SELECT
        l.*,
        u.name AS employee,
        u.department_id,
        d.name AS department
      FROM leave_requests l
      JOIN users u ON u.id = l.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.department_id = ?
         OR u.id = ?
      ORDER BY l.created_at DESC
    `).all(req.user.department_id, req.user.id);
  } else {
    rows = db.prepare(`
      SELECT *
      FROM leave_requests
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id);
  }

  const historyQuery = db.prepare(`
    SELECT
      a.id,
      a.stage,
      a.approver_id,
      a.decision,
      a.notes,
      a.decided_at,
      u.name AS approver_name
    FROM leave_approvals a
    LEFT JOIN users u ON u.id = a.approver_id
    WHERE a.leave_request_id = ?
    ORDER BY a.id ASC
  `);

  const result = rows.map(row => ({
    ...row,
    approvals: historyQuery.all(row.id)
  }));

  res.json(result);
});

// Department Head -> HR -> General Manager.
r.patch('/:id/review', allow('dept_head', 'hr', 'gm'), (req, res) => {
  const { decision, notes } = req.body || {};

  if (!['approve', 'reject'].includes(decision)) {
    return res.status(400).json({ error: 'Invalid decision.' });
  }

  const leave = db.prepare(`
    SELECT
      l.*,
      u.name AS employee,
      u.department_id
    FROM leave_requests l
    JOIN users u ON u.id = l.user_id
    WHERE l.id = ?
  `).get(Number(req.params.id));

  if (!leave) {
    return res.status(404).json({ error: 'Leave request not found.' });
  }

  if (leave.status !== 'pending') {
    return res.status(400).json({ error: 'This leave request has already been decided.' });
  }

  const stage = leave.current_stage || 'department_head';

  if (!stages.includes(stage)) {
    return res.status(400).json({ error: 'Invalid approval stage.' });
  }

  if (!canReviewStage(req.user, stage, leave.department_id)) {
    return res.status(403).json({
      error: 'You are not authorised to review this request at its current stage.'
    });
  }

  const pendingApproval = db.prepare(`
    SELECT *
    FROM leave_approvals
    WHERE leave_request_id = ?
      AND stage = ?
      AND decision = 'pending'
      AND approver_id = ?
  `).get(leave.id, stage, req.user.id);

  if (!pendingApproval) {
    return res.status(400).json({
      error: 'There is no pending approval assigned to you at this stage.'
    });
  }

  const currentIndex = stages.indexOf(stage);
  const nextStage = stages[currentIndex + 1];

  try {
    const review = db.transaction(() => {
      db.prepare(`
        UPDATE leave_approvals
        SET decision = ?,
            notes = ?,
            decided_at = datetime('now')
        WHERE id = ?
          AND decision = 'pending'
      `).run(decision, notes || null, pendingApproval.id);

      if (decision === 'reject') {
        db.prepare(`
          UPDATE leave_requests
          SET status = 'rejected',
              reviewed_by = ?,
              reviewed_at = datetime('now'),
              review_notes = ?,
              current_stage = 'rejected',
              final_decision_by = ?,
              final_decision_at = datetime('now')
          WHERE id = ?
        `).run(req.user.id, notes || null, req.user.id, leave.id);

        notify(
          leave.user_id,
          'Leave request rejected',
          `Your ${leave.type} request (${leave.start_date} to ${leave.end_date}) was rejected at the ${stage.replace('_', ' ')} stage.${notes ? ` Reason: ${notes}` : ''}`,
          '/leave'
        );

        return { status: 'rejected' };
      }

      if (!nextStage) {
        db.prepare(`
          UPDATE leave_requests
          SET status = 'approved',
              reviewed_by = ?,
              reviewed_at = datetime('now'),
              review_notes = ?,
              current_stage = 'approved',
              final_decision_by = ?,
              final_decision_at = datetime('now')
          WHERE id = ?
        `).run(req.user.id, notes || null, req.user.id, leave.id);

        notify(
          leave.user_id,
          'Leave request fully approved',
          `Your ${leave.type} request (${leave.start_date} to ${leave.end_date}) has received final approval.`,
          '/leave'
        );

        return { status: 'approved' };
      }

      const nextApprovers = getStageApprovers(
        nextStage,
        leave.department_id
      );

      if (!nextApprovers.length) {
        throw new Error(
          `No active ${nextStage.replace('_', ' ')} approver is available.`
        );
      }

      db.prepare(`
        UPDATE leave_requests
        SET current_stage = ?
        WHERE id = ?
      `).run(nextStage, leave.id);

      for (const approver of nextApprovers) {
        db.prepare(`
          INSERT INTO leave_approvals (
            leave_request_id,
            stage,
            approver_id,
            decision
          )
          VALUES (?, ?, ?, 'pending')
        `).run(leave.id, nextStage, approver.id);

        notify(
          approver.id,
          'Leave request awaiting your approval',
          `${leave.employee}'s ${leave.type} leave request is ready for your review.`,
          '/leave'
        );
      }

      notify(
        leave.user_id,
        'Leave request updated',
        `Your leave request has been approved by the ${stage.replace('_', ' ')} and forwarded to ${nextStage.replace('_', ' ')}.`,
        '/leave'
      );

      return { status: 'pending', current_stage: nextStage };
    });

    const result = review();

    return res.json({
      ok: true,
      ...result
    });
  } catch (error) {
    console.error('Leave review error:', error);
    return res.status(500).json({
      error: error.message || 'Could not process leave review.'
    });
  }
});

export default r;
