import type { Request, Response } from 'express';
import type { DatabaseHandle } from '../database/connection.js';

export function handleLabDashboardView(db: DatabaseHandle) {
  return (req: Request, res: Response): void => {
    const complaints = db
      .prepare('SELECT id, ticket_ref, subject, status, created_by FROM complaints ORDER BY created_at ASC')
      .all() as any[];

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CampusDesk — Intentionally Vulnerable Security Lab</title>
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #131b2e;
      --border: #dc2626;
      --accent-red: #ef4444;
      --accent-cyan: #38bdf8;
      --text: #f8fafc;
      --text-muted: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding: 1.5rem;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    .header {
      border-bottom: 2px solid var(--accent-red);
      padding-bottom: 1rem;
      margin-bottom: 1.5rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .title-area h1 {
      font-size: 1.75rem;
      color: #fee2e2;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .warning-banner {
      background: #7f1d1d;
      border: 1px solid var(--accent-red);
      color: #fff;
      padding: 1rem 1.25rem;
      border-radius: 6px;
      font-weight: 500;
      margin-bottom: 2rem;
      box-shadow: 0 4px 6px rgba(0,0,0,0.3);
    }
    .auth-bar {
      background: #1e293b;
      padding: 0.75rem 1rem;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 2rem;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .auth-status { font-size: 0.95rem; }
    .auth-actions button {
      background: #334155;
      color: #fff;
      border: 1px solid #64748b;
      padding: 0.4rem 0.8rem;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.85rem;
      margin-left: 0.3rem;
    }
    .auth-actions button:hover { background: #475569; }
    .auth-actions button.active-user {
      background: #b91c1c;
      border-color: #ef4444;
      font-weight: bold;
    }
    .grid { display: grid; grid-template-columns: 1fr; gap: 1.75rem; }
    .card {
      background: var(--card-bg);
      border: 1px solid #334155;
      border-left: 5px solid var(--accent-red);
      border-radius: 8px;
      padding: 1.5rem;
      box-shadow: 0 4px 6px rgba(0,0,0,0.2);
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1rem;
      border-bottom: 1px solid #1e293b;
      padding-bottom: 0.75rem;
    }
    .card-title { font-size: 1.25rem; color: #f87171; }
    .owasp-tag {
      background: #450a0a;
      color: #fca5a5;
      border: 1px solid #991b1b;
      padding: 0.2rem 0.6rem;
      border-radius: 4px;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .section-title { font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent-cyan); margin: 0.75rem 0 0.25rem 0; }
    p, li { color: #cbd5e1; font-size: 0.95rem; }
    ul { padding-left: 1.25rem; }
    code {
      background: #0f172a;
      color: #38bdf8;
      padding: 0.15rem 0.4rem;
      border-radius: 4px;
      font-size: 0.875rem;
      font-family: monospace;
    }
    .demo-controls {
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 1rem;
      margin-top: 1rem;
    }
    .demo-controls input, .demo-controls select {
      background: #1e293b;
      color: #fff;
      border: 1px solid #475569;
      padding: 0.5rem;
      border-radius: 4px;
      margin-right: 0.5rem;
      font-size: 0.9rem;
    }
    .demo-btn {
      background: #b91c1c;
      color: #fff;
      border: none;
      padding: 0.5rem 1rem;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 600;
    }
    .demo-btn:hover { background: #dc2626; }
    .result-box {
      margin-top: 0.75rem;
      background: #020617;
      border: 1px solid #1e293b;
      padding: 0.75rem;
      border-radius: 4px;
      font-family: monospace;
      font-size: 0.85rem;
      color: #4ade80;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 200px;
      overflow-y: auto;
      display: none;
    }
    .comparison-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 0.75rem;
      font-size: 0.875rem;
    }
    .comparison-table th, .comparison-table td {
      border: 1px solid #334155;
      padding: 0.5rem 0.75rem;
      text-align: left;
    }
    .comparison-table th { background: #1e293b; color: #94a3b8; }
    .comparison-table td.vulnerable { background: rgba(220, 38, 38, 0.1); color: #fca5a5; }
    .comparison-table td.secure { background: rgba(34, 197, 94, 0.1); color: #86efac; }
  </style>
</head>
<body>
  <div class="container">
    <header class="header">
      <div class="title-area">
        <h1><span>⚠️</span> CAMPUSDESK — INTENTIONALLY VULNERABLE SECURITY LAB</h1>
        <p style="color:#94a3b8;font-size:0.9rem;">Standalone Laboratory Environment | Port 4001 | Bound strictly to 127.0.0.1</p>
      </div>
      <div>
        <a href="http://127.0.0.1:4000" target="_blank" style="color:#38bdf8;text-decoration:none;font-size:0.9rem;border:1px solid #38bdf8;padding:0.4rem 0.8rem;border-radius:4px;">
          View Secure Mode (Port 4000) &rarr;
        </a>
      </div>
    </header>

    <div class="warning-banner">
      <strong>MANDATORY LAB SAFETY WARNING:</strong> This application contains intentionally vulnerable demonstrations. It is restricted to local, authorized educational testing under the CIA 3 Web Application Security curriculum. Do not expose it to public networks or use it against real systems.
    </div>

    <!-- Active Authentication State & Switcher -->
    <div class="auth-bar">
      <div class="auth-status">
        Current Lab User: <strong id="current-user-display">${req.labUser ? `${req.labUser.displayName} (${req.labUser.email} - ${req.labUser.role.toUpperCase()})` : 'Not Authenticated (Anonymous)'}</strong>
      </div>
      <div class="auth-actions">
        <span style="font-size:0.8rem;color:#94a3b8;margin-right:0.5rem;">Switch Synthetic Identity:</span>
        <button type="button" onclick="loginAs('student1@campus.edu')">Student 1 (CSE)</button>
        <button type="button" onclick="loginAs('student2@campus.edu')">Student 2 (CSE)</button>
        <button type="button" onclick="loginAs('faculty1@campus.edu')">Faculty 1 (CSE)</button>
        <button type="button" onclick="loginAs('hod.cse@campus.edu')">HOD (CSE)</button>
        <button type="button" onclick="loginAs('admin@campus.edu')">Admin</button>
        <button type="button" onclick="logoutLab()" style="border-color:#ef4444;color:#fca5a5;">Logout</button>
      </div>
    </div>

    <div class="grid">

      <!-- SCENARIO 1: CD-LAB-01 (BOLA / IDOR) -->
      <article class="card" id="card-cd-lab-01">
        <div class="card-header">
          <div>
            <h2 class="card-title">CD-LAB-01: Broken Object-Level Authorization (BOLA / IDOR)</h2>
            <p style="color:#94a3b8;font-size:0.85rem;">Vulnerable Route: <code>GET /lab/api/complaints/:id</code></p>
          </div>
          <span class="owasp-tag">OWASP API1:2023 / CWE-639</span>
        </div>
        <p><strong>Vulnerability Description:</strong> The endpoint retrieves complaint records directly by primary key without validating whether the requesting student created the grievance or has legitimate departmental oversight.</p>
        
        <div class="section-title">Safe Reproduction &amp; PoC:</div>
        <p>Log in as <strong>Student 2</strong>, then fetch <strong>Student 1's complaint</strong> (<code>LAB-2026-0001</code> / UUID: <code>${complaints[0]?.id}</code>).</p>
        
        <div class="demo-controls">
          <label style="font-size:0.85rem;">Complaint UUID to inspect:</label>
          <input type="text" id="bola-target-id" value="${complaints[0]?.id || '11111111-1111-4111-8111-000000000001'}" style="width:360px;" />
          <button type="button" class="demo-btn" onclick="executeBolaTest()">Fetch Complaint (BOLA Probe)</button>
          <div id="bola-result" class="result-box"></div>
        </div>

        <table class="comparison-table">
          <thead><tr><th>Implementation</th><th>Behavior on Foreign Complaint Request</th><th>Security Impact</th></tr></thead>
          <tbody>
            <tr><td class="vulnerable">Lab Mode (:4001)</td><td class="vulnerable">HTTP 200 OK — Leaks full narrative and creator details</td><td class="vulnerable">Breach of student confidentiality &amp; horizontal isolation</td></tr>
            <tr><td class="secure">Secure Mode (:4000)</td><td class="secure">HTTP 404 NOT_FOUND — SQL checks WHERE created_by = ?</td><td class="secure">Total confidentiality preserved; prevents IDOR enumeration</td></tr>
          </tbody>
        </table>
      </article>

      <!-- SCENARIO 2: CD-LAB-02 (BFLA) -->
      <article class="card" id="card-cd-lab-02">
        <div class="card-header">
          <div>
            <h2 class="card-title">CD-LAB-02: Broken Function-Level Authorization (BFLA)</h2>
            <p style="color:#94a3b8;font-size:0.85rem;">Vulnerable Route: <code>POST /lab/api/complaints/:id/assign</code></p>
          </div>
          <span class="owasp-tag">OWASP API5:2023 / CWE-285</span>
        </div>
        <p><strong>Vulnerability Description:</strong> The administrative grievance assignment endpoint fails to enforce role checks. Any authenticated caller—including an unprivileged student—can arbitrarily assign grievance investigations to faculty members.</p>
        
        <div class="section-title">Safe Reproduction &amp; PoC:</div>
        <p>As <strong>Student 1</strong>, assign <code>LAB-2026-0003</code> (unassigned ticket) to <strong>Faculty 1</strong> (<code>d1d2d3d4-3333-4333-8333-000000000001</code>).</p>
        
        <div class="demo-controls">
          <input type="text" id="bfla-complaint-id" value="${complaints[2]?.id || '11111111-1111-4111-8111-000000000003'}" style="width:320px;" placeholder="Complaint ID" />
          <input type="text" id="bfla-faculty-id" value="d1d2d3d4-3333-4333-8333-000000000001" style="width:320px;" placeholder="Faculty ID" />
          <button type="button" class="demo-btn" onclick="executeBflaTest()">Assign Faculty as Student</button>
          <div id="bfla-result" class="result-box"></div>
        </div>

        <table class="comparison-table">
          <thead><tr><th>Implementation</th><th>Behavior on Student Assignment Attempt</th><th>Security Impact</th></tr></thead>
          <tbody>
            <tr><td class="vulnerable">Lab Mode (:4001)</td><td class="vulnerable">HTTP 200 OK — Ticket assigned and status mutated</td><td class="vulnerable">Bypasses institutional triage; disrupts staff workloads</td></tr>
            <tr><td class="secure">Secure Mode (:4000)</td><td class="secure">HTTP 403 FORBIDDEN — Server-authoritative HOD check</td><td class="secure">Strict function-level privilege boundary maintained</td></tr>
          </tbody>
        </table>
      </article>

      <!-- SCENARIO 3: CD-LAB-03 (Stored XSS) -->
      <article class="card" id="card-cd-lab-03">
        <div class="card-header">
          <div>
            <h2 class="card-title">CD-LAB-03: Stored Cross-Site Scripting (Stored XSS)</h2>
            <p style="color:#94a3b8;font-size:0.85rem;">Vulnerable Endpoint: <code>POST /lab/api/complaints</code> &amp; View: <code>GET /lab/complaints/:id/view</code></p>
          </div>
          <span class="owasp-tag">OWASP A03:2021 / CWE-79</span>
        </div>
        <p><strong>Vulnerability Description:</strong> The grievance description field is stored without sanitization and subsequently rendered unencoded into an isolated HTML document without a protective Content-Security-Policy.</p>
        
        <div class="section-title">Safe Reproduction &amp; PoC:</div>
        <p>Submit a complaint with harmless local marker <code>&lt;b id="xss-marker" style="color:red;font-size:1.5rem;"&gt;DOM_XSS_DEMO&lt;/b&gt;</code> and open the unencoded lab view.</p>
        
        <div class="demo-controls">
          <input type="text" id="xss-subject" value="XSS Test Grievance" style="width:200px;" />
          <input type="text" id="xss-payload" value='&lt;b id="xss-marker" style="color:#ef4444;"&gt;XSS_MARKER_ACTIVE&lt;/b&gt;&lt;script&gt;console.log("XSS Executed");&lt;/script&gt;' style="width:400px;" />
          <button type="button" class="demo-btn" onclick="executeXssSubmit()">Submit &amp; Open Vulnerable View</button>
          <div id="xss-result" class="result-box"></div>
        </div>

        <table class="comparison-table">
          <thead><tr><th>Implementation</th><th>Render Strategy &amp; Browser Protection</th><th>Security Impact</th></tr></thead>
          <tbody>
            <tr><td class="vulnerable">Lab Mode (:4001)</td><td class="vulnerable">Unencoded HTML interpolation; zero CSP headers</td><td class="vulnerable">Arbitrary script execution in victim browser context</td></tr>
            <tr><td class="secure">Secure Mode (:4000)</td><td class="secure">React 19 contextual DOM encoding + Helmet CSP</td><td class="secure">Payload rendered strictly as plaintext string; zero script execution</td></tr>
          </tbody>
        </table>
      </article>

      <!-- SCENARIO 4: CD-LAB-04 (SQLi) -->
      <article class="card" id="card-cd-lab-04">
        <div class="card-header">
          <div>
            <h2 class="card-title">CD-LAB-04: SQL Injection (Read-Only Bounded Search)</h2>
            <p style="color:#94a3b8;font-size:0.85rem;">Vulnerable Route: <code>GET /lab/api/complaints/search?q=...</code></p>
          </div>
          <span class="owasp-tag">OWASP A03:2021 / CWE-89</span>
        </div>
        <p><strong>Vulnerability Description:</strong> Search query parameter is directly interpolated into a SQL <code>WHERE</code> clause. <em>(Contained safety boundary: strictly executed via single-statement <code>db.prepare().all()</code> projecting non-sensitive summary fields with a hard <code>LIMIT 5</code>; zero <code>db.exec()</code> or credential access)</em>.</p>
        
        <div class="section-title">Safe Reproduction &amp; PoC:</div>
        <p>Submit boolean injection payload: <code>nonexistent' OR '1'='1</code></p>
        
        <div class="demo-controls">
          <input type="text" id="sqli-payload" value="nonexistent' OR '1'='1" style="width:300px;" />
          <button type="button" class="demo-btn" onclick="executeSqliTest()">Execute Search (SQLi Probe)</button>
          <div id="sqli-result" class="result-box"></div>
        </div>

        <table class="comparison-table">
          <thead><tr><th>Implementation</th><th>SQL Construction Strategy</th><th>Security Impact</th></tr></thead>
          <tbody>
            <tr><td class="vulnerable">Lab Mode (:4001)</td><td class="vulnerable">Dynamic string concatenation; returns all complaints up to LIMIT 5</td><td class="vulnerable">Bypasses search filter logic; reveals un-searched records</td></tr>
            <tr><td class="secure">Secure Mode (:4000)</td><td class="secure">Parameterized statement with LIKE ? ESCAPE '\' + ownership filter</td><td class="secure">Searches strictly for the literal string; returns 0 matches</td></tr>
          </tbody>
        </table>
      </article>

      <!-- SCENARIO 5: CD-LAB-05 (User Enumeration & No Rate Limit) -->
      <article class="card" id="card-cd-lab-05">
        <div class="card-header">
          <div>
            <h2 class="card-title">CD-LAB-05: Authentication Abuse &amp; User Enumeration</h2>
            <p style="color:#94a3b8;font-size:0.85rem;">Vulnerable Route: <code>POST /lab/api/auth/login</code></p>
          </div>
          <span class="owasp-tag">OWASP A07:2021 / CWE-204 &amp; CWE-307</span>
        </div>
        <p><strong>Vulnerability Description:</strong> Login endpoint returns distinguishable error messages (<code>"User not found"</code> vs <code>"Wrong password"</code>) and lacks rate limiting, enabling credential stuffing and account harvesting.</p>
        
        <div class="section-title">Safe Reproduction &amp; PoC:</div>
        <p>Compare error response for <code>unknown@campus.edu</code> vs <code>student1@campus.edu</code> (with bad password), and test 6 rapid login requests.</p>
        
        <div class="demo-controls">
          <input type="email" id="enum-email" value="student1@campus.edu" style="width:250px;" />
          <input type="password" id="enum-password" value="WrongPassword!" style="width:200px;" />
          <button type="button" class="demo-btn" onclick="executeEnumProbe()">Test Single Login</button>
          <button type="button" class="demo-btn" style="background:#475569;" onclick="executeBurstProbe()">Rapid 6x Probe (No 429)</button>
          <div id="enum-result" class="result-box"></div>
        </div>

        <table class="comparison-table">
          <thead><tr><th>Implementation</th><th>Error Response &amp; Rate Limiting</th><th>Security Impact</th></tr></thead>
          <tbody>
            <tr><td class="vulnerable">Lab Mode (:4001)</td><td class="vulnerable">Differentiates messages ("User not found" vs "Wrong password"); 0 rate limit</td><td class="vulnerable">Enables username harvesting and unthrottled brute-force attacks</td></tr>
            <tr><td class="secure">Secure Mode (:4000)</td><td class="secure">Uniform 401 "Invalid email or password." + dummy scrypt + 429 rate limit</td><td class="secure">Zero enumeration; throttles abusive login traffic</td></tr>
          </tbody>
        </table>
      </article>

    </div>
  </div>

  <script>
    async function loginAs(email) {
      try {
        const res = await fetch('/lab/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'LabPassword123!' }),
        });
        const data = await res.json();
        if (data.success) {
          document.getElementById('current-user-display').innerText = \`\${data.user.displayName} (\${data.user.email} - \${data.user.role.toUpperCase()})\`;
          alert('Logged in as ' + data.user.email);
        } else {
          alert('Login failed: ' + data.error);
        }
      } catch (e) {
        alert('Network error: ' + e.message);
      }
    }

    async function logoutLab() {
      await fetch('/lab/api/auth/logout', { method: 'POST' });
      document.getElementById('current-user-display').innerText = 'Not Authenticated (Anonymous)';
      alert('Logged out.');
    }

    async function executeBolaTest() {
      const id = document.getElementById('bola-target-id').value;
      const box = document.getElementById('bola-result');
      box.style.display = 'block';
      box.innerText = 'Requesting GET /lab/api/complaints/' + id + '...';
      try {
        const res = await fetch('/lab/api/complaints/' + id);
        const data = await res.json();
        box.innerText = 'HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2);
      } catch (e) {
        box.innerText = 'Error: ' + e.message;
      }
    }

    async function executeBflaTest() {
      const complaintId = document.getElementById('bfla-complaint-id').value;
      const facultyId = document.getElementById('bfla-faculty-id').value;
      const box = document.getElementById('bfla-result');
      box.style.display = 'block';
      box.innerText = 'Submitting POST /lab/api/complaints/' + complaintId + '/assign...';
      try {
        const res = await fetch('/lab/api/complaints/' + complaintId + '/assign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ facultyId }),
        });
        const data = await res.json();
        box.innerText = 'HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2);
      } catch (e) {
        box.innerText = 'Error: ' + e.message;
      }
    }

    async function executeXssSubmit() {
      const subject = document.getElementById('xss-subject').value;
      const description = document.getElementById('xss-payload').value;
      const box = document.getElementById('xss-result');
      box.style.display = 'block';
      try {
        const res = await fetch('/lab/api/complaints', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            departmentId: 'a1b2c3d4-1111-4111-8111-000000000001',
            categoryId: 'b1b2c3d4-2222-4222-8222-000000000001',
            subject,
            description,
            priority: 'high',
          }),
        });
        const data = await res.json();
        box.innerText = 'HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2) + '\\n\\nOpening unencoded view: ' + data.viewUrl;
        if (data.viewUrl) {
          window.open(data.viewUrl, '_blank');
        }
      } catch (e) {
        box.innerText = 'Error: ' + e.message;
      }
    }

    async function executeSqliTest() {
      const q = document.getElementById('sqli-payload').value;
      const box = document.getElementById('sqli-result');
      box.style.display = 'block';
      box.innerText = 'Executing GET /lab/api/complaints/search?q=' + encodeURIComponent(q) + '...';
      try {
        const res = await fetch('/lab/api/complaints/search?q=' + encodeURIComponent(q));
        const data = await res.json();
        box.innerText = 'HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2);
      } catch (e) {
        box.innerText = 'Error: ' + e.message;
      }
    }

    async function executeEnumProbe() {
      const email = document.getElementById('enum-email').value;
      const password = document.getElementById('enum-password').value;
      const box = document.getElementById('enum-result');
      box.style.display = 'block';
      try {
        const res = await fetch('/lab/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        box.innerText = 'HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2);
      } catch (e) {
        box.innerText = 'Error: ' + e.message;
      }
    }

    async function executeBurstProbe() {
      const box = document.getElementById('enum-result');
      box.style.display = 'block';
      box.innerText = 'Sending 6 rapid login requests to test absence of 429 Rate Limiting...\\n';
      for (let i = 1; i <= 6; i++) {
        const res = await fetch('/lab/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'student1@campus.edu', password: 'BadPassword' + i }),
        });
        const data = await res.json();
        box.innerText += \`Probe #\${i}: HTTP \${res.status} -> \${data.error}\\n\`;
      }
      box.innerText += 'Result: Zero 429 responses observed (No Rate Limiting in Lab Mode).';
    }
  </script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  };
}
