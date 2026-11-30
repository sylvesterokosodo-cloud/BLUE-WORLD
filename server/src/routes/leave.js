
import { Router } from 'express';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';

const r = Router();
r.use(authRequired);

function getApprovalStages(employeeRole) {
  if (employeeRole === 'dept_head') return ['hr', 'gm'];
  if (employeeRole === 'hr') return ['gm'];
  if (employeeRole === 'gm') return ['owner_admin'];

  if (employeeRole === 'owner' || employeeRole === 'admin') {
    return [];
  }

  return ['department_head', 'hr', 'gm'];
}

function getStageApprovers(stage, departmentId, requesterId) {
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

  if (stage === 'hr') {
    const approver = db.prepare(`
      SELECT id
      FROM users
      WHERE role = 'hr'
        AND status = 'active'
      ORDER BY id
      LIMIT 1
    `).get();

    return approver ? [approver] : [];
  }

  if (stage === 'gm') {
    const approver = db.prepare(`
      SELECT id
      FROM users
      WHERE role = 'gm'
        AND status = 'active'
      ORDER BY id
      LIMIT 1
    `).get();

    return approver ? [approver] : [];
  }

  if (stage === 'owner_admin') {
    const approver = db.prepare(`
      SELECT id
      FROM users
      WHERE role IN ('owner', 'admin')
        AND status = 'active'
        AND id != ?
      ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, id
      LIMIT 1
    `).get(requesterId);

    return approver ? [approver] : [];
  }

  return [];
}

function canReviewStage(user, stage, departmentId) {
  if (stage === 'department_head') {
    if (user.role !== 'dept_head') return false;

    const department = db.prepare(`
      SELECT head_id
      FROM departments
      WHERE id = ?
    `).get(departmentId);

    return Boolean(
      department &&
      Number(department.head_id) === Number(user.id) &&
      Number(user.department_id) === Number(departmentId)
    );
  }

  if (stage === 'hr') return user.role === 'hr';
  if (stage === 'gm') return user.role === 'gm';

  if (stage === 'owner_admin') {
    return ['owner', 'admin'].includes(user.role);
  }

  return false;
}

function stageLabel(stage) {
  const labels = {
    department_head: 'Department Head',
    hr: 'HR',
    gm: 'General Manager',
    owner_admin: 'Owner/Admin'
  };

  return labels[stage] || stage;
}

function notifyApprover(approver, employeeName, leaveType, leaveId) {
  notify(
    approver.id,
    'Leave request awaiting your approval',
    `${employeeName}'s ${leaveType} leave request is awaiting your review.`,
    '/leave'
  );
}

// Submit a leave request.
r.post('/', (req, res) => {
  const { type, start_date, end_date, reason } = req.body || {};

  if (!type || !start_date || !end_date) {
    return res.status(400).json({
      error: 'Leave type, start date and end date are required.'
    });
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start_date) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end_date) ||
    start_date > end_date
  ) {
    return res.status(400).json({
      error: 'Please enter valid leave dates.'
    });
  }

  const employee = db.prepare(`
    SELECT id, name, role, department_id
    FROM users
    WHERE id = ?
      AND status = 'active'
  `).get(req.user.id);

  if (!employee) {
    return res.status(400).json({
      error: 'Active employee account not found.'
    });
  }

  const stages = getApprovalStages(employee.role);

  if (!stages.length) {
    return res.status(400).json({
      error: 'Owner/Admin leave requests need a separately configured higher-level approver. Self-approval is not allowed.'
    });
  }

  const firstStage = stages[0];

  if (firstStage === 'department_head' && !employee.department_id) {
    return res.status(400).json({
      error: 'You must be assigned to a department before requesting leave.'
    });
  }

  const approvers = getStageApprovers(
    firstStage,
    employee.department_id,
    employee.id
  );

  if (!approvers.length) {
    return res.status(400).json({
      error: `No active ${stageLabel(firstStage)} approver is configured. Please contact the administrator.`
    });
  }

  try {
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
        VALUES (?, ?, ?, ?, ?, 'pending', ?)
      `).run(
        employee.id,
        type,
        start_date,
        end_date,
        reason || null,
        firstStage
      );

      const leaveId = Number(result.lastInsertRowid);

      db.prepare(`
        INSERT INTO leave_approvals (
          leave_request_id,
          stage,
          approver_id,
          decision
        )
        VALUES (?, ?, ?, 'pending')
      `).run(leaveId, firstStage, approvers[0].id);

      notifyApprover(
        approvers[0],
        employee.name,
        type,
        leaveId
      );

      return leaveId;
    });

    const id = createRequest();

    return res.status(201).json({
      id,
      status: 'pending',
      current_stage: firstStage,
      message: `Leave request submitted to ${stageLabel(firstStage)}.`
    });
  } catch (error) {
    console.error('Leave submission error:', error);

    return res.status(500).json({
      error: 'Could not submit leave request.'
    });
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
    `).all(req.user.department_id || -1, req.user.id);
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

  res.json(rows.map(row => ({
    ...row,
    approvals: historyQuery.all(row.id)
  })));
});

// Review a request at its current approval stage.
r.patch(
  '/:id/review',
  allow('dept_head', 'hr', 'gm', 'owner', 'admin'),
  (req, res) => {
    const { decision, notes } = req.body || {};

    if (!['approve', 'reject'].includes(decision)) {
      return res.status(400).json({
        error: 'Select approve or reject.'
      });
    }

    const leave = db.prepare(`
      SELECT
        l.*,
        u.name AS employee,
        u.role AS employee_role,
        u.department_id
      FROM leave_requests l
      JOIN users u ON u.id = l.user_id
      WHERE l.id = ?
    `).get(Number(req.params.id));

    if (!leave) {
      return res.status(404).json({
        error: 'Leave request not found.'
      });
    }

    if (leave.status !== 'pending') {
      return res.status(400).json({
        error: 'This leave request has already been decided.'
      });
    }

    const stage = leave.current_stage;

    if (!stage || !getApprovalStages(leave.employee_role).includes(stage)) {
      if (!(stage === 'owner_admin' && leave.employee_role === 'gm')) {
        return res.status(400).json({
          error: 'This leave request has an invalid approval stage.'
        });
      }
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
        error: 'This request is not currently assigned to you for approval.'
      });
    }

    const stages = getApprovalStages(leave.employee_role);
    const currentIndex = stages.indexOf(stage);
    const nextStage = currentIndex >= 0
      ? stages[currentIndex + 1]
      : null;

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
          `).run(
            req.user.id,
            notes || null,
            req.user.id,
            leave.id
          );

          notify(
            leave.user_id,
            'Leave request rejected',
            `Your ${leave.type} request (${leave.start_date} to ${leave.end_date}) was rejected at the ${stageLabel(stage)} stage.${notes ? ` Reason: ${notes}` : ''}`,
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
          `).run(
            req.user.id,
            notes || null,
            req.user.id,
            leave.id
          );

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
          leave.department_id,
          leave.user_id
        );

        if (!nextApprovers.length) {
          throw new Error(
            `No active ${stageLabel(nextStage)} approver is configured. The request has not been advanced.`
          );
        }

        db.prepare(`
          UPDATE leave_requests
          SET current_stage = ?
          WHERE id = ?
        `).run(nextStage, leave.id);

        db.prepare(`
          INSERT INTO leave_approvals (
            leave_request_id,
            stage,
            approver_id,
            decision
          )
          VALUES (?, ?, ?, 'pending')
        `).run(leave.id, nextStage, nextApprovers[0].id);

        notify(
          nextApprovers[0].id,
          'Leave request awaiting your approval',
          `${leave.employee}'s ${leave.type} leave request has been forwarded to you.`,
          '/leave'
        );

        notify(
          leave.user_id,
          'Leave request updated',
          `Your leave request has been approved by ${stageLabel(stage)} and forwarded to ${stageLabel(nextStage)}.`,
          '/leave'
        );

        return {
          status: 'pending',
          current_stage: nextStage
        };
      });

      return res.json({
        ok: true,
        ...review()
      });
    } catch (error) {
      console.error('Leave review error:', error);

      return res.status(400).json({
        error: error.message || 'Could not process leave review.'
      });
    }
  }
);

export default r;
