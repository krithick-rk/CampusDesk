import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { verifyPassword } from '../../../apps/api/src/utils/password.js';
import type { DatabaseHandle } from '../database/connection.js';

export function createLabAuthRouter(db: DatabaseHandle): Router {
  const router = Router();

  const findUserByEmailStmt = db.prepare(`
    SELECT id, email, password_hash, display_name, role, department_id, is_active
    FROM users
    WHERE email = ?
  `);

  const createSessionStmt = db.prepare(`
    INSERT INTO sessions (id, token_hash, csrf_secret, user_id, created_at, last_seen_at, expires_at, revoked_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
  `);

  const revokeSessionStmt = db.prepare(`
    UPDATE sessions SET revoked_at = ? WHERE id = ?
  `);

  /**
   * CD-LAB-05: Authentication Abuse & User Enumeration
   * Intentionally differentiates error messages ("User not found" vs "Wrong password")
   * and omits all rate limiting / lockout mechanisms.
   */
  router.post('/login', async (req: Request, res: Response) => {
    const { email, password } = req.body || {};

    if (!email || typeof email !== 'string') {
      res.status(400).json({ success: false, error: 'Email is required.' });
      return;
    }

    const user = findUserByEmailStmt.get(email.trim().toLowerCase()) as any;

    // VULNERABILITY (CD-LAB-05): Differentiates non-existent email from invalid password
    if (!user) {
      res.status(401).json({
        success: false,
        error: 'User not found',
        vulnerability: 'CD-LAB-05: Observable message difference confirms email existence',
      });
      return;
    }

    if (!password || typeof password !== 'string') {
      res.status(400).json({ success: false, error: 'Password is required.' });
      return;
    }

    const isMatch = await verifyPassword(password, user.password_hash);
    if (!isMatch) {
      // VULNERABILITY (CD-LAB-05): Leaks that the email is valid, but the password was incorrect
      res.status(401).json({
        success: false,
        error: 'Wrong password',
        vulnerability: 'CD-LAB-05: Observable message difference confirms email existence',
      });
      return;
    }

    if (user.is_active !== 1) {
      res.status(403).json({ success: false, error: 'Account suspended.' });
      return;
    }

    // Generate session token (256-bit random)
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const sessionId = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString();
    const nowIso = now.toISOString();

    const csrfSecret = crypto.randomBytes(32).toString('hex');
    createSessionStmt.run(sessionId, tokenHash, csrfSecret, user.id, nowIso, nowIso, expiresAt);

    // Set isolated lab session cookie (separate from campusdesk_session)
    res.setHeader(
      'Set-Cookie',
      `campusdesk_lab_session=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax`,
    );

    res.json({
      success: true,
      message: 'Logged in to CampusDesk Vulnerability Lab.',
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
        departmentId: user.department_id,
      },
    });
  });

  router.get('/me', (req: Request, res: Response) => {
    if (!req.labUser) {
      res.status(401).json({ success: false, error: 'Not authenticated in lab.' });
      return;
    }
    res.json({ success: true, user: req.labUser });
  });

  router.post('/logout', (req: Request, res: Response) => {
    if (req.labSessionId) {
      revokeSessionStmt.run(new Date().toISOString(), req.labSessionId);
    }
    res.setHeader(
      'Set-Cookie',
      'campusdesk_lab_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
    );
    res.json({ success: true, message: 'Logged out of lab.' });
  });

  return router;
}
