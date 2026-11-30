import type { Request, Response } from 'express';
import type { DatabaseHandle } from '../database/connection.js';

/**
 * CD-LAB-03: Stored Cross-Site Scripting (Stored XSS)
 * Renders the complaint description directly into the HTML response without contextual escaping.
 * Served strictly within lab mode on 127.0.0.1:4001 (never mounted in secure app).
 */
export function handleVulnerableComplaintView(db: DatabaseHandle) {
  const getComplaintStmt = db.prepare(`
    SELECT c.*, d.name AS department_name, cat.name AS category_name, u.display_name AS creator_name
    FROM complaints c
    JOIN departments d ON c.department_id = d.id
    JOIN complaint_categories cat ON c.category_id = cat.id
    JOIN users u ON c.created_by = u.id
    WHERE c.id = ?
  `);

  return (req: Request, res: Response): void => {
    const { id } = req.params;
    const complaint = getComplaintStmt.get(id) as any;

    if (!complaint) {
      res.status(404).send(`
        <!DOCTYPE html>
        <html lang="en">
        <head><title>Complaint Not Found - CampusDesk Lab</title></head>
        <body style="font-family:sans-serif;padding:2rem;">
          <h1>Complaint Not Found</h1>
          <p>No complaint with ID <code>${id}</code> exists in the lab database.</p>
          <a href="/lab">Back to Lab Dashboard</a>
        </body>
        </html>
      `);
      return;
    }

    // Set HTML response WITHOUT CSP restricting inline scripts
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    // VULNERABILITY (CD-LAB-03): Direct string interpolation of untrusted user input (complaint.description)
    // without contextual HTML encoding or sanitizer:
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>[LAB DEMO] ${complaint.subject} - CD-LAB-03 View</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f1f5f9; padding: 2rem; margin: 0; }
    .container { max-width: 800px; margin: 0 auto; background: #1e293b; border-radius: 8px; border: 1px solid #dc2626; padding: 2rem; }
    .banner { background: #991b1b; color: #fef2f2; padding: 0.75rem 1rem; border-radius: 4px; font-weight: bold; margin-bottom: 1.5rem; }
    .badge { display: inline-block; padding: 0.25rem 0.5rem; background: #334155; border-radius: 4px; font-size: 0.875rem; }
    .description-box { background: #0f172a; border: 1px dashed #ef4444; border-radius: 6px; padding: 1.5rem; margin: 1.5rem 0; min-height: 100px; }
    .meta { color: #94a3b8; font-size: 0.9rem; line-height: 1.6; }
    a { color: #38bdf8; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <div class="banner">
      ⚠️ CAMPUSDESK VULNERABILITY LAB — CD-LAB-03 STORED XSS DEMONSTRATION VIEW
    </div>
    <h2>Ticket: ${complaint.ticket_ref} — ${complaint.subject}</h2>
    <div class="meta">
      <strong>Category:</strong> ${complaint.category_name} |
      <strong>Department:</strong> ${complaint.department_name} |
      <strong>Status:</strong> <span class="badge">${complaint.status}</span><br>
      <strong>Submitted by:</strong> ${complaint.creator_name} on ${complaint.created_at}
    </div>

    <h3>Grievance Narrative (Unencoded DOM Output):</h3>
    <div class="description-box" id="complaint-description-content">
      <!-- VULNERABILITY INJECTION POINT: Raw unescaped user description -->
      ${complaint.description}
    </div>

    <div style="margin-top:2rem;border-top:1px solid #334155;padding-top:1rem;">
      <a href="/lab">&larr; Return to Vulnerability Lab Dashboard</a>
    </div>
  </div>
</body>
</html>`;

    res.send(html);
  };
}
