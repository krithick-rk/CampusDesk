import path from 'node:path';

export interface LabRuntimeConfig {
  host: '127.0.0.1';
  port: number;
  nodeEnv: 'development' | 'test';
  dbPath: string;
  labSecret: string;
  sessionCookieName: 'campusdesk_lab_session';
}

/**
 * Validates and enforces fail-closed safety invariants for the isolated vulnerability lab
 * per docs/LAB_SAFETY.md and AGENTS.md §3.
 */
export function loadLabConfig(sourceEnv: NodeJS.ProcessEnv = process.env): LabRuntimeConfig {
  const host = sourceEnv.HOST || '127.0.0.1';
  if (host !== '127.0.0.1') {
    throw new Error(`[LAB FATAL] Refusing startup: HOST must be exactly "127.0.0.1" (received "${host}"). Lab mode must never bind to public, LAN, or 0.0.0.0 interfaces.`);
  }

  const labMode = sourceEnv.CAMPUSDESK_LAB_MODE;
  if (labMode !== 'true') {
    throw new Error('[LAB FATAL] Refusing startup: CAMPUSDESK_LAB_MODE must be explicitly set to "true".');
  }

  const nodeEnv = sourceEnv.NODE_ENV || 'development';
  if (!['development', 'test'].includes(nodeEnv)) {
    throw new Error(`[LAB FATAL] Refusing startup: NODE_ENV must be "development" or "test" (received "${nodeEnv}"). Lab mode is strictly prohibited in production or staging.`);
  }

  const port = Number(sourceEnv.LAB_PORT || 4001);
  const dbPath = sourceEnv.CAMPUSDESK_LAB_DB_PATH || 'data/campusdesk-lab.db';
  const labSecret = sourceEnv.CAMPUSDESK_LAB_SECRET || 'lab-secret-key-minimum-32-chars-long-for-campusdesk-lab';

  return {
    host: '127.0.0.1',
    port,
    nodeEnv: nodeEnv as 'development' | 'test',
    dbPath: path.resolve(dbPath),
    labSecret,
    sessionCookieName: 'campusdesk_lab_session',
  };
}
