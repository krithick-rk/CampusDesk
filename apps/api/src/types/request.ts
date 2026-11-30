import type { DepartmentSummaryDto, UserRole } from '@campusdesk/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId: string | null;
  department: DepartmentSummaryDto | null;
  supportAccessEnabled: boolean;
}

export interface AuthenticatedSession {
  id: string;
  csrfSecret: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string;
    user?: AuthenticatedUser;
    session?: AuthenticatedSession;
    validatedBody?: unknown;
    validatedQuery?: unknown;
    validatedParams?: Record<string, string>;
  }
}
