import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type BetterSqlite3 from 'better-sqlite3';
import { DATABASE_URL, sqlite } from './index.js';

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (email)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    "order" INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,
  `CREATE INDEX IF NOT EXISTS tasks_user_id_status_idx ON tasks (user_id, status)`,
];

export function runMigrations(connection: BetterSqlite3.Database = sqlite): void {
  connection.transaction(() => {
    for (const statement of MIGRATIONS) {
      connection.exec(statement);
    }
  })();
}

// Only self-execute (and close the shared connection) when run directly as a
// script. Importing this module — e.g. to prepare a test database — must not
// tear down the connection that the rest of the app is using.
const isCliEntrypoint =
  process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntrypoint) {
  runMigrations();
  console.log(`Migrations applied to ${DATABASE_URL}`);
  sqlite.close();
}
