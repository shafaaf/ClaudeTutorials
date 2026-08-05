# `src/db/` — Database Layer

Owned by: DB Engineer. See root `CLAUDE.md` for cross-layer rules and file
ownership boundaries.

## What lives here

| File | Purpose |
|------|---------|
| `schema.ts` | Drizzle table definitions for `users` and `tasks`, plus inferred TS types (`User`, `NewUser`, `Task`, `NewTask`) and the `TASK_STATUSES` enum. |
| `index.ts` | Opens the SQLite connection and exports the Drizzle `db` client. |
| `migrate.ts` | Hand-written `CREATE TABLE` migrations (idempotent, `IF NOT EXISTS`). |
| `seed.ts` | Wipes and repopulates the DB with two demo users and sample tasks. |

## How it works

**Storage.** SQLite is a single file, not a server — no separate DB process to
start. `index.ts` opens it with `better-sqlite3` in WAL mode
(`journal_mode = WAL`) with `foreign_keys = ON`, and wraps that connection with
Drizzle ORM. The file path comes from `DATABASE_URL` in `.env`, defaulting to
`./sqlite.db` at the project root.

**Schema.** Two tables:
- `users` — `id`, unique `email`, bcrypt `password`, `name`, `createdAt`.
- `tasks` — `id`, `title`, nullable `description`, `status` (enum:
  `todo` / `in_progress` / `done`, default `todo`), `userId` (FK →
  `users.id`, `ON DELETE CASCADE`), `order` (position within its status
  column), `createdAt`, `updatedAt` (auto-bumped via `$onUpdate`).

A composite index on `(userId, status)` backs the API's "get my tasks sorted
by column" query.

**Migrations.** `migrate.ts` runs a fixed list of raw SQL statements inside a
transaction, each `IF NOT EXISTS` — there's no migration framework or version
table, just idempotent statements that are safe to re-run. Run it with:
```bash
npx tsx src/db/migrate.ts
# or
npm run db:migrate
```

**Seeding.** `seed.ts` deletes all existing `tasks`/`users` rows and inserts
two demo accounts (`alice@example.com`, `bob@example.com`, password
`password123` for both) with six sample tasks each spread across the three
status columns. Run with:
```bash
npx tsx src/db/seed.ts
# or
npm run db:seed
```
Both scripts guard their `if (isCliEntrypoint)` self-execution block so that
importing them (e.g. from tests, which import `seed()` to build fixtures)
doesn't trigger a real run or close the shared connection as a side effect.

**Consumers.** The API layer (`src/api/routes/`) imports `db`, `users`,
`tasks`, and `TASK_STATUSES` from this layer's `index.ts` — it never touches
`sqlite.db` directly. Changing a column name or type here is a breaking
change for `src/api/`.

## Gotchas

- The dev DB file (`sqlite.db`) is shared across everyone running the app
  locally — running `seed.ts` against it wipes real working data, not just a
  test fixture.
- Tests use a separate throwaway SQLite file per suite (`tests/.tmp/`), not
  the dev `sqlite.db` — see `tests/CLAUDE.md` if present, or the root
  `CLAUDE.md` ownership table.
