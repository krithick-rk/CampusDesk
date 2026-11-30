import http from 'node:http';
import express, { type Express } from 'express';
import { loadLabConfig } from '../config/env.js';
import { openLabDatabase, migrateLabDatabase, type DatabaseHandle } from '../database/connection.js';
import { createLabAuthMiddleware } from '../middleware/auth.js';
import { createLabAuthRouter } from '../routes/auth.js';
import { createLabComplaintsRouter } from '../routes/complaints.js';
import { handleVulnerableComplaintView } from '../ui/view.js';
import { handleLabDashboardView } from '../web/dashboard.js';

export function createLabApp(db: DatabaseHandle): { app: Express } {
  const app = express();

  // Basic middleware
  app.use(express.json());
  app.use(createLabAuthMiddleware(db));

  // CORS for local loopback testing if needed
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || 'http://127.0.0.1:4001');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Lab UI routes
  app.get('/', handleLabDashboardView(db));
  app.get('/lab', handleLabDashboardView(db));

  // CD-LAB-03: Vulnerable unencoded HTML view
  app.get('/lab/complaints/:id/view', handleVulnerableComplaintView(db));

  // Lab API routes
  app.use('/lab/api/auth', createLabAuthRouter(db));
  app.use('/lab/api/complaints', createLabComplaintsRouter(db));

  // Fallback 404 handler for unrecognized lab routes
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: `Lab route "${req.method} ${req.path}" not found.`,
    });
  });

  return { app };
}

export function startLabServer(customPort?: number): { server: http.Server; db: DatabaseHandle } {
  const config = loadLabConfig();
  const db = openLabDatabase(config.dbPath);
  migrateLabDatabase(db);

  const { app } = createLabApp(db);
  const server = http.createServer(app);
  const port = customPort || config.port;

  server.listen(port, config.host, () => {
    console.log(`[campusdesk-lab] =======================================================`);
    console.log(`[campusdesk-lab] INTENTIONALLY VULNERABLE SECURITY LAB ACTIVE`);
    console.log(`[campusdesk-lab] Listening on http://${config.host}:${port}`);
    console.log(`[campusdesk-lab] Lab Database: ${config.dbPath}`);
    console.log(`[campusdesk-lab] Session Cookie: ${config.sessionCookieName}`);
    console.log(`[campusdesk-lab] Educational testing only. DO NOT EXPOSE PUBLICLY.`);
    console.log(`[campusdesk-lab] =======================================================`);
  });

  return { server, db };
}

// CLI Startup if run directly: node or tsx lab/vulnerable/api/server.ts
import { fileURLToPath } from 'node:url';
import path from 'node:path';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { server, db } = startLabServer();

    const shutdown = () => {
      console.log('\n[campusdesk-lab] Shutting down vulnerability lab server...');
      server.close(() => {
        db.close();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err: any) {
    console.error('[campusdesk-lab] Fatal startup error:', err?.message || err);
    process.exit(1);
  }
}
