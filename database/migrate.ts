import { pathToFileURL } from 'node:url';
import { loadEnvIfPresent } from '../apps/api/src/config/env.js';
import { openDatabase, runMigrations } from './client.js';

export function migrateDatabase(dbPath?: string): { dbPath: string; applied: number } {
  loadEnvIfPresent();
  const targetDbPath =
    dbPath ?? process.env.CAMPUSDESK_SECURE_DB_PATH ?? 'data/campusdesk-secure.db';
  const db = openDatabase(targetDbPath);
  try {
    const applied = runMigrations(db);
    return { dbPath: targetDbPath, applied };
  } finally {
    db.close();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  try {
    const result = migrateDatabase();
    console.log(
      `[db:migrate] Database ready at ${result.dbPath} (migrations applied: ${String(result.applied)}).`,
    );
  } catch (err) {
    console.error('[db:migrate] Migration failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
