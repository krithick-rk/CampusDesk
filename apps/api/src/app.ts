import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type Request, type Response } from 'express';
import { openDatabase, runMigrations, type DatabaseHandle } from './db/connection.js';
import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import {
  jsonBodyParser,
  requireJsonContentType,
} from './middleware/bodyAndContentType.js';
import { createCsrfMiddleware } from './middleware/csrf.js';
import { errorHandlerMiddleware } from './middleware/errorHandler.js';
import { createOriginAndCorsMiddleware } from './middleware/originAndCors.js';
import { LoginRateLimiter, type RateLimitConfig } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createSecurityHeadersMiddleware } from './middleware/securityHeaders.js';
import { createAdminRouter } from './modules/admin/routes.js';
import { createAuthRouter } from './modules/auth/routes.js';
import { createComplaintsRouter } from './modules/complaints/routes.js';
import { createDirectoriesRouter } from './modules/directories/routes.js';
import { createHealthRouter } from './modules/health/routes.js';
import { createHodRouter } from './modules/hod/routes.js';
import { createNotificationsRouter } from './modules/notifications/routes.js';
import { sendError } from './utils/http.js';

export interface CreateAppOptions {
  db?: DatabaseHandle;
  dbPath?: string;
  allowedOrigins?: string[];
  isTls?: boolean;
  webDistDir?: string | null;
  now?: () => number;
  disableRateLimit?: boolean;
  rateLimitConfig?: RateLimitConfig;
}

export interface CreatedApp {
  app: Express;
  db: DatabaseHandle;
  ownsDb: boolean;
}

function resolveDefaultWebDistDir(): string | null {
  const cwdCandidate = path.resolve(process.cwd(), 'apps', 'web', 'dist');
  if (fs.existsSync(path.join(cwdCandidate, 'index.html'))) {
    return cwdCandidate;
  }

  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const repoCandidate = path.resolve(moduleDir, '../../../apps/web/dist');
  if (fs.existsSync(path.join(repoCandidate, 'index.html'))) {
    return repoCandidate;
  }

  const monorepoCandidate = path.resolve(moduleDir, '../../web/dist');
  if (fs.existsSync(path.join(monorepoCandidate, 'index.html'))) {
    return monorepoCandidate;
  }

  return null;
}

export function createApp(options: CreateAppOptions = {}): CreatedApp {
  const ownsDb = options.db === undefined;
  const db =
    options.db ??
    (() => {
      const opened = openDatabase(options.dbPath ?? 'data/campusdesk-secure.db');
      runMigrations(opened);
      return opened;
    })();

  const isTls = options.isTls ?? false;
  const now = options.now ?? (() => Date.now());
  const allowedOrigins =
    options.allowedOrigins ??
    (isTls
      ? ['https://127.0.0.1:4443']
      : ['http://127.0.0.1:5173', 'http://127.0.0.1:4000']);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);

  // 1. Request ID & Security Headers
  app.use(requestIdMiddleware);
  app.use(createSecurityHeadersMiddleware(isTls));

  // 2. Explicit 404 on /lab/* in Phase 2 Secure Mode (LAB_SAFETY.md)
  app.use('/lab', (req: Request, res: Response) => {
    sendError(res, req.requestId, 'NOT_FOUND', 'Resource not found.');
  });

  // 3. Body size limit (100 KB), Content-Type enforcement, and exact Origin/CORS
  app.use('/api', requireJsonContentType);
  app.use('/api', jsonBodyParser);
  app.use('/api', createOriginAndCorsMiddleware(db, allowedOrigins, now));

  const rateLimiter = options.disableRateLimit
    ? null
    : new LoginRateLimiter(options.rateLimitConfig);
  const authenticate = createAuthenticateMiddleware(db, now);
  const csrf = createCsrfMiddleware(db, now);

  // 4. Mount REST API routes
  app.use('/api', createHealthRouter());
  app.use(
    '/api',
    createAuthRouter({
      db,
      isTls,
      now,
      rateLimiter,
      authenticate,
      csrf,
    }),
  );
  app.use('/api', createDirectoriesRouter(db, authenticate));
  app.use(
    '/api',
    createComplaintsRouter({
      db,
      now,
      authenticate,
      csrf,
    }),
  );
  app.use('/api', createHodRouter(db, now, authenticate));
  app.use(
    '/api',
    createAdminRouter({
      db,
      now,
      authenticate,
      csrf,
    }),
  );
  app.use(
    '/api',
    createNotificationsRouter({
      db,
      now,
      authenticate,
      csrf,
    }),
  );

  // 5. Unknown /api/* JSON 404 fallback
  app.use('/api', (req: Request, res: Response) => {
    sendError(res, req.requestId, 'NOT_FOUND', 'Endpoint not found.');
  });

  // 6. Optional built SPA static serving for single-origin :4000 / :4443
  const resolvedWebDist =
    options.webDistDir === null
      ? null
      : (options.webDistDir ?? resolveDefaultWebDistDir());

  if (resolvedWebDist && fs.existsSync(path.join(resolvedWebDist, 'index.html'))) {
    app.use(express.static(resolvedWebDist));
    app.get(/^(?!\/api(?:\/|$)|\/lab(?:\/|$)).*/, (req: Request, res: Response) => {
      res.sendFile(path.join(resolvedWebDist, 'index.html'));
    });
  } else {
    app.use((req: Request, res: Response) => {
      sendError(res, req.requestId, 'NOT_FOUND', 'Resource not found.');
    });
  }

  // 7. Safe centralized error handler
  app.use(errorHandlerMiddleware);

  return { app, db, ownsDb };
}
