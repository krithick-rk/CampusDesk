export {
  applyPragmas,
  createDatabaseConnection,
  openDatabase,
  resolveMigrationsDir,
  runInImmediateTransaction,
  runMigrations,
} from '../apps/api/src/db/connection.js';

export type { DatabaseHandle } from '../apps/api/src/db/connection.js';
