import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import type { DatabaseHandle } from '../database/connection.js';
import { requireLabAuth } from '../middleware/auth.js';

export function createLabComplaintsRouter(db: DatabaseHandle): Router {
  const router = Router();

  /**
   * CD-LAB-04: SQL Injection (Read-Only Bounded Search)
   * Dynamically interpolates search parameter 'q' into SQL query.
   * STRICT SAFETY BOUNDARY:
   * - Executed strictly via single-statement db.prepare(sql).all() (db.exec() forbidden)
   * - Returns ONLY non-sensitive summary fields: id, ticket_ref, subject, status
   * - Enforces hard LIMIT 5
   * - Zero DROP, UPDATE, DELETE, or joins to users/sessions/credentials.
   */
  router.get('/search', (req: Request, res: Response) => {
    const rawQ = req.query.q;
    const q = typeof rawQ === 'string' ? rawQ : '';

    if (!q.trim()) {
      res.json({ success: true, count: 0, items: [] });
      return;
    }

    try {
      // VULNERABILITY (CD-LAB-04): String interpolation into SQL WHERE clause
      const sql = `SELECT id, ticket_ref, subject, status FROM complaints WHERE subject = '${q}' OR subject LIKE '%${q}%' LIMIT 5`;
      const stmt = db.prepare(sql);
      const rows = stmt.all();

      res.json({
        success: true,
        vulnerability: 'CD-LAB-04: Unsanitized search parameter dynamically interpolated into SQL statement',
        queryExecuted: sql,
        count: rows.length,
        items: rows,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: 'Database syntax error during search execution.',
        details: err?.message,
      });
    }
  });

  /**
   * Complaint List (for Lab Dashboard view)
   */
  router.get('/', (req: Request, res: Response) => {
    const rows = db
      .prepare(`
        SELECT c.id, c.ticket_ref, c.subject, c.status, c.priority, c.created_by,
               u.display_name AS creator_name, d.name AS department_name
        FROM complaints c
        JOIN users u ON c.created_by = u.id
        JOIN departments d ON c.department_id = d.id
        ORDER BY c.created_at DESC
        LIMIT 20
      `)
      .all();

    res.json({ success: true, items: rows });
  });

  /**
   * CD-LAB-01: Broken Object-Level Authorization (BOLA / IDOR)
   * Authenticated endpoint that queries complaint by ID without checking
   * if the user is the owner (created_by) or in the authorized department.
   */
  router.get('/:id', requireLabAuth, (req: Request, res: Response) => {
    const { id } = req.params;

    // VULNERABILITY (CD-LAB-01): Missing ownership check (WHERE created_by = ?)
    const complaint = db
      .prepare(`
        SELECT c.*, d.name AS department_name, d.code AS department_code,
               cat.name AS category_name, u.display_name AS creator_name, u.email AS creator_email
        FROM complaints c
        JOIN departments d ON c.department_id = d.id
        JOIN complaint_categories cat ON c.category_id = cat.id
        JOIN users u ON c.created_by = u.id
        WHERE c.id = ?
      `)
      .get(id) as any;

    if (!complaint) {
      res.status(404).json({ success: false, error: 'Complaint not found in lab.' });
      return;
    }

    res.json({
      success: true,
      vulnerability: 'CD-LAB-01: BOLA/IDOR - Complaint returned regardless of ownership or role',
      authenticatedUser: req.labUser,
      complaint,
    });
  });

  /**
   * CD-LAB-02: Broken Function-Level Authorization (BFLA)
   * Allows any authenticated user (e.g. Student) to assign faculty to a complaint.
   * In Secure Mode, only HOD or Admin in the same department can perform assignment.
   */
  router.post('/:id/assign', requireLabAuth, (req: Request, res: Response) => {
    const { id } = req.params;
    const { facultyId } = req.body || {};

    if (!facultyId || typeof facultyId !== 'string') {
      res.status(400).json({ success: false, error: 'facultyId is required.' });
      return;
    }

    // Verify complaint exists
    const complaint = db.prepare('SELECT id, status, department_id FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      res.status(404).json({ success: false, error: 'Complaint not found.' });
      return;
    }

    // Verify faculty exists
    const faculty = db.prepare('SELECT id, display_name, role FROM users WHERE id = ?').get(facultyId) as any;
    if (!faculty) {
      res.status(404).json({ success: false, error: 'Faculty member not found.' });
      return;
    }

    // VULNERABILITY (CD-LAB-02): NO ROLE CHECK!
    // Students can perform this privileged administrative assignment.
    const nowIso = new Date().toISOString();
    const historyId = crypto.randomUUID();

    db.transaction(() => {
      db.prepare(`
        UPDATE complaints
        SET assigned_to = ?, status = 'assigned', updated_at = ?
        WHERE id = ?
      `).run(faculty.id, nowIso, id);

      db.prepare(`
        INSERT INTO complaint_status_history (
          id, complaint_id, changed_by, old_status, new_status, reason, created_at
        ) VALUES (?, ?, ?, ?, 'assigned', 'Lab demonstration assignment without role check', ?)
      `).run(historyId, id, req.labUser!.id, complaint.status, nowIso);
    })();

    res.json({
      success: true,
      vulnerability: 'CD-LAB-02: BFLA - Privileged assignment executed without HOD/Admin role authorization',
      assignedBy: req.labUser,
      assignedTo: faculty,
      complaintId: id,
      newStatus: 'assigned',
    });
  });

  /**
   * Complaint Intake (Intake for CD-LAB-03 Stored XSS)
   * Stores raw description without input sanitization or tag stripping.
   */
  router.post('/', requireLabAuth, (req: Request, res: Response) => {
    const { departmentId, categoryId, subject, description, priority } = req.body || {};

    if (!departmentId || !categoryId || !subject || !description) {
      res.status(400).json({ success: false, error: 'departmentId, categoryId, subject, and description are required.' });
      return;
    }

    const complaintId = crypto.randomUUID();
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const ticketRef = `LAB-${new Date().getFullYear()}-${randomSeq}`;
    const nowIso = new Date().toISOString();
    const effectivePriority = ['low', 'standard', 'high', 'urgent'].includes(priority) ? priority : 'standard';

    // VULNERABILITY (CD-LAB-03 Intake): Stores raw description unencoded into database
    db.prepare(`
      INSERT INTO complaints (
        id, ticket_ref, created_by, department_id, category_id,
        assigned_to, subject, description, priority, status,
        resolved_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, 'submitted', NULL, ?, ?)
    `).run(
      complaintId,
      ticketRef,
      req.labUser!.id,
      departmentId,
      categoryId,
      subject.trim(),
      description, // Raw unencoded HTML/JS stored
      effectivePriority,
      nowIso,
      nowIso,
    );

    res.json({
      success: true,
      message: 'Complaint submitted to Vulnerability Lab.',
      complaintId,
      ticketRef,
      viewUrl: `/lab/complaints/${complaintId}/view`,
    });
  });

  return router;
}
