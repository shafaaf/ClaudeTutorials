import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TMP_DIR = path.join(HERE, '.tmp');

/**
 * Boots the real Express app against a throwaway SQLite file.
 *
 * The env vars have to be set before `src/db/index.ts` is first imported, so the
 * app is pulled in dynamically here rather than with a static import. Migrations
 * run in a child process because `src/db/migrate.ts` closes the shared
 * connection when it finishes.
 *
 * Vitest gives each test file its own worker process, so `name` only needs to be
 * unique per file.
 */
export async function createTestApp(name: string): Promise<Express> {
  const dbPath = path.join(TMP_DIR, `${name}.db`);

  mkdirSync(TMP_DIR, { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${dbPath}${suffix}`, { force: true });
  }

  // dotenv does not overwrite vars that are already set, so these win over .env.
  process.env.DATABASE_URL = dbPath;
  process.env.JWT_SECRET ??= 'test-secret';

  execFileSync(path.join(ROOT, 'node_modules', '.bin', 'tsx'), ['src/db/migrate.ts'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: dbPath },
    stdio: 'ignore',
  });

  const { app } = await import('../src/api/index.js');
  return app;
}
