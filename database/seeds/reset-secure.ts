import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnvIfPresent } from '../../apps/api/src/config/env.js';
import { openDatabase, runMigrations } from '../client.js';
import { assertValidSeedPassword, seedSecureDatabase } from './seed-secure.js';

export async function resetSecureDatabase(
  dbPath?: string,
  rawSeedPassword?: string,
): Promise<string> {
  loadEnvIfPresent();
  const targetDbPath =
    dbPath ?? process.env.CAMPUSDESK_SECURE_DB_PATH ?? 'data/campusdesk-secure.db';
  const seedPassword = assertValidSeedPassword(
    rawSeedPassword ?? process.env.CAMPUSDESK_SEED_PASSWORD,
  );

  const resolvedPath = path.resolve(targetDbPath);
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${resolvedPath}${suffix}`;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }

  const db = openDatabase(targetDbPath);
  try {
    runMigrations(db);
    await seedSecureDatabase(db, seedPassword);
  } finally {
    db.close();
  }

  return targetDbPath;
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  resetSecureDatabase()
    .then((dbPath) => {
      console.log(`[db:reset:secure] Reset and re-seeded database at ${dbPath}.`);
    })
    .catch((err) => {
      console.error(
        '[db:reset:secure] Reset failed:',
        err instanceof Error ? err.message : err,
      );
      process.exit(1);
    });
}
