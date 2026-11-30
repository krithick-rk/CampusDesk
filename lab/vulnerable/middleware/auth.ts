import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { DatabaseHandle } from '../database/connection.js';

export interface LabUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  departmentId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      labUser?: LabUser;
      labSessionId?: string;
    }
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx < 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function createLabAuthMiddleware(db: DatabaseHandle) {
  const findSessionStmt = db.prepare(`
    SELECT s.id AS session_id, s.expires_at, s.revoked_at,
           u.id AS user_id, u.email, u.display_name, u.role, u.department_id, u.is_active
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token_hash = ?
  `);

  return (req: Request, _res: Response, next: NextFunction): void => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies['campusdesk_lab_session'];

    if (!token) {
      return next();
    }

    try {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const row = findSessionStmt.get(tokenHash) as any;

      if (!row || row.revoked_at !== null || row.is_active !== 1) {
        return next();
      }

      const nowIso = new Date().toISOString();
      if (row.expires_at <= nowIso) {
        return next();
      }

      req.labSessionId = row.session_id;
      req.labUser = {
        id: row.user_id,
        email: row.email,
        displayName: row.display_name,
        role: row.role,
        departmentId: row.department_id,
      };
    } catch {
      // Ignore token decode errors
    }

    next();
  };
}

export function requireLabAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.labUser) {
    res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required. Please log in to the CampusDesk Vulnerability Lab.',
      },
    });
    return;
  }
  next();
}
