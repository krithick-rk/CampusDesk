import fs from 'node:fs';
import path from 'node:path';
import { seedLabDatabase } from './seed-lab.js';

export async function resetLabDatabase(dbPath: string = 'data/campusdesk-lab.db'): Promise<void> {
  const resolved = path.resolve(dbPath);

  // Safety invariant: NEVER delete or touch secure database
  if (resolved.includes('campusdesk-secure') || resolved.includes('secure.db')) {
    throw new Error(`ABORT: resetLabDatabase attempted to target secure database: ${resolved}`);
  }

  // Remove lab db and its WAL/SHM artifacts if present
  for (const suffix of ['', '-wal', '-shm']) {
    const targetFile = `${resolved}${suffix}`;
    if (fs.existsSync(targetFile)) {
      fs.unlinkSync(targetFile);
    }
  }

  await seedLabDatabase(resolved);
}

import { fileURLToPath } from 'node:url';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  resetLabDatabase()
    .then(() => {
      console.log('[campusdesk-lab] Lab database reset and re-seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[campusdesk-lab] Lab reset failed:', err);
      process.exit(1);
    });
}
