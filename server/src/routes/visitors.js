
import { Router } from 'express';
import { randomBytes } from 'crypto';
import db from '../db.js';
import { authRequired, allow, notify } from '../auth.js';


const r = Router();
r.use(authRequired);

// Active employees available for visitor appointment and host selection.
r.get('/hosts', (req, res) => {
  const hosts = db.prepare(`
    SELECT
      u.id,
      u.name,
      u.email,
      u.role,
      u.department_id,
      d.name AS department
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE u.status = 'active'
      AND u.role != 'security'
    ORDER BY u.name
  `).all();

  res.json(hosts);
});

const securityRoles = ['security', 'admin', 'owner'];
const managementRoles = ['admin', 'owner', 'gm', 'hr'];

function makeAccessCode() {
  let code;

  do {
    code = randomBytes(4).toString('hex').toUpperCase();
  } while (
    db.prepare('SELECT id FROM visitors WHERE access_code = ?').get(code)
  );

  return code;
}

function getHost(hostUserId) {
  return db.prepare(`
    SELECT id, name, email, role, department_id, status
    FROM users
    WHERE id = ? AND status = 'active'
  `).get(Number(hostUserId));
}

function recordEvent(visitorId, eventType, userId, details = null) {
  db.prepare(`
    INSERT INTO visitor_events (
      visitor_id,
      event_type,
      performed_by,
      details
    )
    VALUES (?, ?, ?, ?)
  `).run(visitorId, eventType, userId, details);
}

function getVisitor(id) {
  return db.prepare(`
    SELECT
      v.*,
      host.name AS host_name,
      host.email AS host_email,
      d.name AS department,
      logger.name AS logger_name,
      checker.name AS checked_out_by_name
    FROM visitors v
    LEFT JOIN users host ON host.id = v.host_user_id
    LEFT JOIN departments d ON d.id = v.department_id
    LEFT JOIN users logger ON logger.id = v.logged_by
    LEFT JOIN users checker ON checker.id = v.checked_out_by
    WHERE v.id = ?
  `).get(Number(id));
}

// List visitor records.
// Security and management can see all records.
// Employees can see visits assigned to them as host.
r.get('/', (req, res) => {
  let rows;

  if (securityRoles.includes(req.user.role) ||
      managementRoles.includes(req.user.role)) {
    rows = db.prepare(`
      SELECT
        v.*,
        host.name AS host_name,
        host.email AS host_email,
        d.name AS department,
        logger.name AS logger_name,
        checker.name AS checked_out_by_name
      FROM visitors v
      LEFT JOIN users host ON host.id = v.host_user_id
      LEFT JOIN departments d ON d.id = v.department_id
      LEFT JOIN users logger ON logger.id = v.logged_by
      LEFT JOIN users checker ON checker.id = v.checked_out_by
      ORDER BY
        CASE WHEN v.visit_status IN ('inside', 'pending_host') THEN 0 ELSE 1 END,
        v.created_at DESC
      LIMIT 500
    `).all();
  } else {
    rows = db.prepare(`
      SELECT
        v.*,
        host.name AS host_name,
        d.name AS department
      FROM visitors v
      LEFT JOIN users host ON host.id = v.host_user_id
      LEFT JOIN departments d ON d.id = v.department_id
      WHERE v.host_user_id = ?
      ORDER BY v.created_at DESC
      LIMIT 200
    `).all(req.user.id);
  }

 res.json(rows.map(({ access_code, ...visitor }) => visitor));
});

// Staff schedule an appointment for a visitor.

// Staff schedule an appointment for their own visitor.
// The logged-in account is automatically recorded as the receiver/host.
r.post(
  '/appointments',
  allow('owner', 'admin', 'gm', 'hr', 'dept_head', 'employee'),
  (req, res) => {
    const { name, phone, purpose, appointment_at } = req.body || {};

    if (!name || !String(name).trim() || !appointment_at) {
      return res.status(400).json({
        error: 'Visitor name and appointment date/time are required.'
      });
    }

    // The creator is always the receiver. Never accept a host from the browser.
    const host = getHost(req.user.id);

    if (!host) {
      return res.status(400).json({
        error: 'Your account is not an active employee and cannot receive visitors.'
      });
    }

    const appointmentDate = new Date(appointment_at);

    if (
      Number.isNaN(appointmentDate.getTime()) ||
      appointmentDate.getTime() < Date.now() - 5 * 60 * 1000
    ) {
      return res.status(400).json({
        error: 'Enter a valid appointment date and time in the future.'
      });
    }

    // Always use the receiver's registered department.
    const selectedDepartment = host.department_id || null;

    const code = makeAccessCode();
    const expiresAt = new Date(
      appointmentDate.getTime() + 12 * 60 * 60 * 1000
    ).toISOString();

    try {
      const create = db.transaction(() => {
        const result = db.prepare(`
          INSERT INTO visitors (
            name,
            phone,
            purpose,
            host,
            logged_by,
            visit_type,
            department_id,
            host_user_id,
            appointment_at,
            appointment_created_by,
            access_code,
            access_code_expires_at,
            host_status,
            visit_status
          )
          VALUES (?, ?, ?, ?, ?, 'appointment', ?, ?, ?, ?, ?, ?, 'not_requested', 'scheduled')
        `).run(
          String(name).trim(),
          phone || null,
          purpose || null,
          host.name,
          req.user.id,
          selectedDepartment,
          req.user.id,
          appointmentDate.toISOString(),
          req.user.id,
          code,
          expiresAt
        );

        const id = Number(result.lastInsertRowid);

        recordEvent(
          id,
          'appointment_created',
          req.user.id,
          `Appointment scheduled for ${appointmentDate.toISOString()}`
        );

        notify(
          req.user.id,
          'Visitor appointment created',
          `Your appointment for ${name} has been scheduled successfully.`,
          '/visitors'
        );

        return id;
      });

      const id = create();

      res.status(201).json({
        id,
        access_code: code,
        receiver: host.name,
        department_id: selectedDepartment,
        appointment_at: appointmentDate.toISOString(),
        expires_at: expiresAt,
        message: 'Appointment created successfully.'
      });
    } catch (error) {
      console.error('Visitor appointment error:', error);
      res.status(500).json({
        error: 'Unable to create visitor appointment.'
      });
    }
  }
);


// Security registers an unexpected walk-in visitor.
r.post(
  '/walk-ins',
  allow(...securityRoles),
  (req, res) => {
    const {
      name,
      phone,
      purpose,
      host_user_id,
      department_id
    } = req.body || {};

    if (!name || !String(name).trim() || !host_user_id) {
      return res.status(400).json({
        error: 'Visitor name and intended host are required.'
      });
    }

    const host = getHost(host_user_id);

    if (!host) {
      return res.status(400).json({
        error: 'The intended host is not an active employee.'
      });
    }

    const selectedDepartment = department_id
      ? Number(department_id)
      : host.department_id;

    if (
      selectedDepartment &&
      !db.prepare('SELECT id FROM departments WHERE id = ?')
        .get(selectedDepartment)
    ) {
      return res.status(400).json({
        error: 'The selected department does not exist.'
      });
    }

    try {
      const create = db.transaction(() => {
        const result = db.prepare(`
          INSERT INTO visitors (
            name,
            phone,
            purpose,
            host,
            logged_by,
            visit_type,
            department_id,
            host_user_id,
            host_status,
            visit_status
          )
          VALUES (?, ?, ?, ?, ?, 'walk_in', ?, ?, 'pending', 'pending_host')
        `).run(
          String(name).trim(),
          phone || null,
          purpose || null,
          host.name,
          req.user.id,
          selectedDepartment || null,
          host.id
        );

        const id = Number(result.lastInsertRowid);

        recordEvent(
          id,
          'walk_in_registered',
          req.user.id,
          'Waiting for host verification.'
        );

        notify(
          host.id,
          'Walk-in visitor verification required',
          `${name} is at the security gate requesting to see you. Please approve or decline the visit.`,
          '/visitors'
        );

        return id;
      });

      const id = create();

      res.status(201).json({
        id,
        visit_status: 'pending_host',
        message: 'Visitor registered. Waiting for host verification.'
      });
    } catch (error) {
      console.error('Walk-in registration error:', error);
      res.status(500).json({
        error: 'Unable to register walk-in visitor.'
      });
    }
  }
);

// Security verifies an appointment access code and admits the visitor.
r.post('/:id/verify-code', allow(...securityRoles), (req, res) => {
  const { access_code } = req.body || {};
  const visitor = getVisitor(req.params.id);

  if (!visitor) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  if (visitor.visit_type !== 'appointment') {
    return res.status(400).json({
      error: 'Access-code verification is only for appointments.'
    });
  }

  if (visitor.visit_status !== 'scheduled') {
    return res.status(400).json({
      error: 'This appointment is not awaiting entry.'
    });
  }

  if (
    !access_code ||
    String(access_code).trim().toUpperCase() !== visitor.access_code
  ) {
    return res.status(400).json({
      error: 'Incorrect visitor access code.'
    });
  }

  if (
    !visitor.access_code_expires_at ||
    new Date(visitor.access_code_expires_at).getTime() < Date.now()
  ) {
    return res.status(400).json({
      error: 'This visitor access code has expired.'
    });
  }

  try {
    db.transaction(() => {
      db.prepare(`
        UPDATE visitors
        SET time_in = datetime('now'),
            entry_authorised_by = ?,
            entry_authorised_at = datetime('now'),
            visit_status = 'inside'
        WHERE id = ? AND visit_status = 'scheduled'
      `).run(req.user.id, visitor.id);

      recordEvent(
        visitor.id,
        'appointment_entry_authorised',
        req.user.id,
        'Appointment access code verified.'
      );

      notify(
        visitor.host_user_id,
        'Your visitor has arrived',
        `${visitor.name} has arrived and Security has verified the appointment access code.`,
        '/visitors'
      );
    })();

    res.json({
      ok: true,
      message: 'Access code verified. Visitor entry recorded.',
      visitor: getVisitor(visitor.id)
    });
  } catch (error) {
    console.error('Appointment verification error:', error);
    res.status(500).json({
      error: 'Unable to verify visitor entry.'
    });
  }
});

// Host approves or declines a walk-in visitor.
r.post('/:id/host-response', (req, res) => {
  const { decision, notes } = req.body || {};
  const visitor = getVisitor(req.params.id);

  if (!visitor) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  if (Number(visitor.host_user_id) !== Number(req.user.id)) {
    return res.status(403).json({
      error: 'Only the intended host can respond to this request.'
    });
  }

  if (
    visitor.visit_type !== 'walk_in' ||
    visitor.visit_status !== 'pending_host' ||
    visitor.host_status !== 'pending'
  ) {
    return res.status(400).json({
      error: 'This walk-in request is no longer awaiting your response.'
    });
  }

  if (!['approve', 'decline'].includes(decision)) {
    return res.status(400).json({
      error: 'Choose approve or decline.'
    });
  }

  const nextStatus = decision === 'approve' ? 'approved' : 'declined';
  const nextVisitStatus = decision === 'approve' ? 'awaiting_entry' : 'declined';

  try {
    db.transaction(() => {
      db.prepare(`
        UPDATE visitors
        SET host_status = ?,
            host_confirmed_at = datetime('now'),
            visit_status = ?
        WHERE id = ? AND host_status = 'pending'
      `).run(nextStatus, nextVisitStatus, visitor.id);

      recordEvent(
        visitor.id,
        `host_${decision}`,
        req.user.id,
        notes || null
      );

      notify(
        visitor.logged_by,
        decision === 'approve'
          ? 'Walk-in visitor approved'
          : 'Walk-in visitor declined',
        `${visitor.name}'s visit request was ${decision === 'approve' ? 'approved' : 'declined'} by ${req.user.name}.${notes ? ` Note: ${notes}` : ''}`,
        '/visitors'
      );
    })();

    res.json({
      ok: true,
      visit_status: nextVisitStatus,
      message: decision === 'approve'
        ? 'Visitor approved. Security can now authorise entry.'
        : 'Visitor declined. Entry must not be granted.'
    });
  } catch (error) {
    console.error('Host response error:', error);
    res.status(500).json({
      error: 'Unable to record host response.'
    });
  }
});

// Security admits a walk-in after host approval.
r.post('/:id/entry', allow(...securityRoles), (req, res) => {
  const visitor = getVisitor(req.params.id);

  if (!visitor) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  if (
    visitor.visit_type !== 'walk_in' ||
    visitor.host_status !== 'approved' ||
    visitor.visit_status !== 'awaiting_entry'
  ) {
    return res.status(400).json({
      error: 'The host must approve this visitor before entry can be authorised.'
    });
  }

  try {
    db.transaction(() => {
      db.prepare(`
        UPDATE visitors
        SET time_in = datetime('now'),
            entry_authorised_by = ?,
            entry_authorised_at = datetime('now'),
            visit_status = 'inside'
        WHERE id = ? AND visit_status = 'awaiting_entry'
      `).run(req.user.id, visitor.id);

      recordEvent(
        visitor.id,
        'walk_in_entry_authorised',
        req.user.id,
        'Entry authorised after host approval.'
      );

      notify(
        visitor.host_user_id,
        'Your visitor has entered',
        `${visitor.name} has been admitted by Security.`,
        '/visitors'
      );
    })();

    res.json({
      ok: true,
      message: 'Visitor entry recorded.',
      visitor: getVisitor(visitor.id)
    });
  } catch (error) {
    console.error('Visitor entry error:', error);
    res.status(500).json({
      error: 'Unable to authorise visitor entry.'
    });
  }
});

// Host marks the visit as finished.
r.post('/:id/finish', (req, res) => {
  const visitor = getVisitor(req.params.id);

  if (!visitor) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  if (
    Number(visitor.host_user_id) !== Number(req.user.id) &&
    !['owner', 'admin'].includes(req.user.role)
  ) {
    return res.status(403).json({
      error: 'Only the host can mark this visit as finished.'
    });
  }

  if (visitor.visit_status !== 'inside' || visitor.time_out) {
    return res.status(400).json({
      error: 'This visitor is not currently inside.'
    });
  }

  try {
    db.transaction(() => {
      db.prepare(`
        UPDATE visitors
        SET host_finished_at = datetime('now'),
            visit_status = 'awaiting_checkout'
        WHERE id = ? AND visit_status = 'inside' AND time_out IS NULL
      `).run(visitor.id);

      recordEvent(
        visitor.id,
        'host_marked_finished',
        req.user.id,
        'Host confirmed that the visit has ended.'
      );

      notify(
        visitor.logged_by,
        'Visitor ready for checkout',
        `${visitor.name}'s host has marked the visit as finished. Security must confirm physical departure.`,
        '/visitors'
      );

      const securityUsers = db.prepare(`
        SELECT id
        FROM users
        WHERE role = 'security' AND status = 'active'
      `).all();

      for (const securityUser of securityUsers) {
        notify(
          securityUser.id,
          'Visitor awaiting final checkout',
          `${visitor.name}'s host has marked the visit as finished. Please confirm departure at the gate.`,
          '/visitors'
        );
      }
    })();

    res.json({
      ok: true,
      visit_status: 'awaiting_checkout',
      message: 'Visit marked as finished. Security must complete final checkout.'
    });
  } catch (error) {
    console.error('Host finish error:', error);
    res.status(500).json({
      error: 'Unable to mark visit as finished.'
    });
  }
});

// Security records the visitor's physical departure.
r.patch('/:id/checkout', allow(...securityRoles), (req, res) => {
  const visitor = getVisitor(req.params.id);

  if (!visitor) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  if (visitor.time_out || visitor.visit_status === 'checked_out') {
    return res.status(400).json({
      error: 'This visitor has already been checked out.'
    });
  }

  if (
    visitor.visit_status !== 'awaiting_checkout' ||
    !visitor.host_finished_at
  ) {
    return res.status(400).json({
      error: 'The host must mark the visit as finished before Security can check out the visitor.'
    });
  }

  try {
    db.transaction(() => {
      db.prepare(`
        UPDATE visitors
        SET time_out = datetime('now'),
            checked_out_by = ?,
            visit_status = 'checked_out'
        WHERE id = ?
          AND time_out IS NULL
          AND visit_status = 'awaiting_checkout'
      `).run(req.user.id, visitor.id);

      recordEvent(
        visitor.id,
        'security_checkout',
        req.user.id,
        'Security confirmed the visitor physically left the premises.'
      );

      notify(
        visitor.host_user_id,
        'Visitor checked out',
        `${visitor.name} has been checked out by Security.`,
        '/visitors'
      );
    })();

    res.json({
      ok: true,
      message: 'Final security checkout recorded.',
      visitor: getVisitor(visitor.id)
    });
  } catch (error) {
    console.error('Visitor checkout error:', error);
    res.status(500).json({
      error: 'Unable to complete visitor checkout.'
    });
  }
});

// View the audit history for a visitor.
r.get('/:id/events', (req, res) => {
  const visitor = getVisitor(req.params.id);

  if (!visitor) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  const canView =
    securityRoles.includes(req.user.role) ||
    managementRoles.includes(req.user.role) ||
    Number(visitor.host_user_id) === Number(req.user.id);

  if (!canView) {
    return res.status(403).json({
      error: 'You are not authorised to view this visitor history.'
    });
  }

  const events = db.prepare(`
    SELECT
      e.*,
      u.name AS performed_by_name
    FROM visitor_events e
    LEFT JOIN users u ON u.id = e.performed_by
    WHERE e.visitor_id = ?
    ORDER BY e.created_at ASC, e.id ASC
  `).all(visitor.id);

  res.json(events);
});

export default r;
