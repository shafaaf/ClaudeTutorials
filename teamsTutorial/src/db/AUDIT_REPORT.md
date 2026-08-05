# `src/db/` Audit Report

**Author:** db-engineer
**Date:** 2026-08-05
**Scope:** `src/db/` only — `schema.ts`, `index.ts`, `migrate.ts`, `seed.ts`

This was a review-and-harden pass over an existing working implementation, not a
greenfield build or a redesign. No files outside `src/db/` were modified.

---

## What was reviewed

All four files in `src/db/`, checked against two sources of truth:

1. The spec in `CLAUDE.md` — table shapes, column nullability, the
   `todo` / `in_progress` / `done` status enum, coding standards, TypeScript
   strict mode.
2. How the API layer actually consumes the db layer. `src/api/routes/auth.ts`
   and `src/api/routes/tasks.ts` were read as **read-only reference** to check
   for drift between what the schema provides and what callers expect.

Verification was done empirically against a throwaway copy of the database.
The shared `sqlite.db` was **not** touched, so other teammates' working data
was left intact.

---

## Bugs found and fixed

### 1. `migrate.ts` and `seed.ts` closed the shared DB connection on import

**Severity:** high — would have broken the integrator's test suite.

Both scripts performed their work as a top-level side effect and then called
`sqlite.close()` on the connection exported by `index.ts`. That connection is a
module-level singleton shared with `src/api/`.

The consequence: importing either module — which is the natural way to build
test fixtures — would tear down the connection the rest of the app uses. Every
subsequent query would throw:

```
TypeError: The database connection is not open
```

**Fix.** Each script now exports its work as a callable function and
self-executes only when it is the process entrypoint:

- `migrate.ts` exports `runMigrations(connection?: BetterSqlite3.Database)`,
  defaulting to the shared connection.
- `seed.ts` exports `seed(): Promise<{ users: number; tasks: number }>`.

The CLI path is guarded by an entrypoint check comparing `process.argv[1]`
against `import.meta.url`. Console logging moved into that guarded block so
importing the modules is quiet as well as side-effect free.

**Verified:** `npm run db:migrate` and `npm run db:seed` produce byte-identical
output to before; importing both modules leaves `sqlite.open === true`.

### 2. `tasks.updatedAt` had no auto-update at the db layer

**Severity:** low — latent, not currently user-visible.

`schema.ts` gave `updatedAt` a `DEFAULT (unixepoch())` for inserts but nothing
to advance it on update. The column's whole purpose is to track last
modification, and that guarantee lived only in API call sites rather than in the
schema.

**Fix.** Added `.$onUpdate(() => new Date())` to the column in `schema.ts`. This
is a client-side default, so **no migration is required** and the on-disk schema
is unchanged.

> **Caveat, stated honestly:** `$onUpdate` was confirmed present in the
> installed drizzle-orm 0.33 API surface, the project typechecks clean, and
> updates still write a valid `Date`. However, the specific test of *bumping a
> backdated row* was cancelled before it ran, so that exact behavior is
> **unverified**. The change is strictly additive and cannot regress anything:
> `src/api/routes/tasks.ts` already sets `updatedAt: new Date()` explicitly on
> both of its write paths, so correct behavior holds either way.

---

## Verified correct (no changes needed)

The existing implementation was in good shape. The following were confirmed by
running against a disposable database copy:

| Area | Result |
|---|---|
| Schema drift | Live `sqlite.db` schema matches `migrate.ts` exactly |
| Migration idempotency | `migrate.ts` ran twice cleanly, no errors |
| Seed re-runnability | `seed.ts` ran twice cleanly, stable row counts |
| Email uniqueness | Duplicate insert rejected: `UNIQUE constraint failed: users.email` |
| Status enum | Bad value rejected: `CHECK constraint failed: status IN (...)` |
| FK cascade | Deleting a user removed all 6 of their tasks, zero orphans |
| `foreign_keys` pragma | Confirmed `ON` — cascade is per-connection, and `index.ts` sets it |
| Password hashing | Seed users are bcrypt-hashed at **10 salt rounds**, not plaintext |
| Hash compatibility | `bcrypt.compare('password123', hash)` → `true`, matching `auth.ts`'s register flow |
| Timestamps | Round-trip as real `Date` objects; `mode: 'timestamp'` + `unixepoch()` seconds are consistent |
| Type exports | `User`, `NewUser`, `Task`, `NewTask` correctly inferred and imported by the API layer |
| Spec conformance | All columns match `CLAUDE.md`, including nullable `description` and the `"order"` quoted identifier |
| TypeScript | `npx tsc --noEmit` clean project-wide under strict mode |

Notably, the plaintext-seeded-password bug flagged as a possibility in the
review brief **was not present** — `seed.ts` already hashed correctly.

---

## Items routed to other teammates

### → integrator (actionable)

`migrate.ts` and `seed.ts` are now safe to import for test setup:

```ts
import { runMigrations } from '../src/db/migrate.js';
import { seed } from '../src/db/seed.js';
```

⚠️ **`seed()` deletes all users and tasks.** Point `DATABASE_URL` at a temp file
in the test environment. Never run it against the dev `sqlite.db` that other
teammates are working with.

`runMigrations()` optionally accepts its own `better-sqlite3` connection if a
fully isolated test database is preferable to the shared singleton.

### → backend-dev (defense-in-depth, no action required)

The unique index on `users.email` is **case-sensitive**, so at the database
level `Alice@x.com` and `alice@x.com` are distinct rows.

This is currently airtight because `auth.ts` normalizes with
`.trim().toLowerCase()` on **both** register and login. The caveat is that the
guarantee depends on every future writer remembering to normalize.

The index was deliberately left alone rather than swapped for a `lower(email)`
expression index: changing a unique index on the live database mid-sprint would
break teammates, since `CREATE UNIQUE INDEX IF NOT EXISTS` will not replace an
existing index of the same name.

### → known limitation (no action needed now)

`migrate.ts` is **snapshot-only** — every statement is
`CREATE TABLE / INDEX IF NOT EXISTS`. It is idempotent but not *evolutionary*: a
future column addition would silently fail to apply to an already-existing
database, with the migration reporting success.

Nothing is broken today — the live schema matches the code exactly. When the
schema next changes, either:

- use the already-installed `drizzle-kit` (`generate` plus the drizzle
  migrator, which maintains a proper migration journal), or
- delete `sqlite.db` and re-migrate from scratch.

---

## Summary

Two real bugs fixed, both in files owned by db-engineer. The remainder of the db
layer was verified correct against the spec and left unchanged — no speculative
features, extra tables, or new abstractions were added.
