import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

export type DatabaseHandle = Database.Database;

/**
 * Enforces mandatory SQLite pragmas on every connection per docs/DATA_DICTIONARY.md
 * and docs/TECHNICAL_DECISIONS.md ADR-002.
 */
export function applyPragmas(db: DatabaseHandle): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  const fkEnabled = Number(db.pragma('foreign_keys', { simple: true }));
  if (fkEnabled !== 1) {
    throw new Error('Failed to enforce SQLite PRAGMA foreign_keys = ON.');
  }
}

/**
 * Opens a better-sqlite3 database connection and enforces mandatory PRAGMAs.
 */
export function openDatabase(dbPath: string): DatabaseHandle {
  const isMemory = dbPath === ':memory:' || dbPath.startsWith('file::memory:');
  const resolvedPath = isMemory ? dbPath : path.resolve(dbPath);

  if (!isMemory) {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new Database(resolvedPath);
  applyPragmas(db);
  return db;
}

export const createDatabaseConnection = openDatabase;

export function resolveMigrationsDir(explicitDir?: string): string {
  if (explicitDir) {
    return path.resolve(explicitDir);
  }

  const cwdCandidate = path.resolve(process.cwd(), 'database', 'migrations');
  if (fs.existsSync(cwdCandidate)) {
    return cwdCandidate;
  }

  // Fallback relative to apps/api/src/db/ or apps/api/dist/db/
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const repoCandidate = path.resolve(moduleDir, '../../../../database/migrations');
  if (fs.existsSync(repoCandidate)) {
    return repoCandidate;
  }

  throw new Error('Unable to locate database/migrations directory.');
}

/**
 * Runs idempotent SQL migrations in lexicographical order while preserving
 * the strict 9-table schema (tracks progress via PRAGMA user_version).
 */
export function runMigrations(db: DatabaseHandle, explicitMigrationsDir?: string): number {
  const migrationsDir = resolveMigrationsDir(explicitMigrationsDir);
  const files = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const currentVersion = Number(db.pragma('user_version', { simple: true }));
  let appliedCount = 0;

  for (const fileName of files) {
    const match = /^(\d+)_/.exec(fileName);
    if (!match) {
      continue;
    }
    const migrationVersion = Number(match[1]);
    if (!Number.isInteger(migrationVersion) || migrationVersion <= currentVersion) {
      continue;
    }

    const sqlPath = path.join(migrationsDir, fileName);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    db.exec(sql);
    appliedCount += 1;
  }

  if (appliedCount > 0 && files.length > 0) {
    const latestFile = files[files.length - 1];
    const latestMatch = latestFile ? /^(\d+)_/.exec(latestFile) : null;
    if (latestMatch) {
      const latestVersion = Number(latestMatch[1]);
      if (Number.isInteger(latestVersion) && latestVersion === 1) {
        db.pragma('user_version = 1');
      } else if (Number.isInteger(latestVersion) && latestVersion > 1) {
        db.pragma('user_version = 2');
      }
    }
  }

  return appliedCount;
}

/**
 * Executes a synchronous callback inside an explicit SQLite BEGIN IMMEDIATE transaction.
 */
export function runInImmediateTransaction<T>(db: DatabaseHandle, fn: () => T): T {
  const tx = db.transaction(fn);
  return tx.immediate();
}
