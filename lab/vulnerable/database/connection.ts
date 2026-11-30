import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type DatabaseHandle = Database.Database;

/**
 * Enforces SQLite PRAGMAs on the isolated lab database.
 */
export function applyLabPragmas(db: DatabaseHandle): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
}

/**
 * Opens or creates the isolated laboratory database.
 * Strictly separate from data/campusdesk-secure.db.
 */
export function openLabDatabase(dbPath: string = 'data/campusdesk-lab.db'): DatabaseHandle {
  const resolvedPath = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new Database(resolvedPath);
  applyLabPragmas(db);
  return db;
}

/**
 * Applies the 9-table blueprint schema to the lab database using database/migrations/001_initial.sql.
 */
export function migrateLabDatabase(db: DatabaseHandle): void {
  const migrationPath = path.resolve(process.cwd(), 'database', 'migrations', '001_initial.sql');
  if (!fs.existsSync(migrationPath)) {
    throw new Error(`Lab database migration file not found at: ${migrationPath}`);
  }

  const sql = fs.readFileSync(migrationPath, 'utf8');
  db.exec(sql);
}
