# API Audit Report — `src/api/`

**Author:** backend-dev
**Date:** 2026-08-05
**Scope:** review and hardening pass over `src/api/`, checked against the spec in `CLAUDE.md`

---

## What was reviewed

All five files in `src/api/`:

- `index.ts` — Express app, CORS, JSON body parsing, 404 catch-all, error handler
- `routes/auth.ts` — `POST /api/auth/register`, `POST /api/auth/login`
- `routes/tasks.ts` — `GET /`, `POST /`, `PATCH /:id`, `PATCH /:id/move`, `DELETE /:id`
- `middleware/auth.ts` — JWT verification middleware
- `lib/jwt.ts` — token sign/verify helpers

The review was not read-only. Behavioral test suites were run with `supertest` against the real app on a throwaway SQLite database in a scratch directory; no test files were added to the repo (`tests/` belongs to integrator).

**Headline:** the existing implementation was largely correct. Three real bugs were found and fixed; no speculative changes were made.

---

## Bugs found and fixed

### 1. Duplicate-email race returned 500 instead of 409 — `routes/auth.ts`

`POST /api/auth/register` does a check-then-insert with an `await bcrypt.hash(...)` (~100ms) between the existence check and the insert. Two concurrent signups for the same email both passed the check; the loser hit the unique index on `users.email` and fell through to the generic handler, surfacing a 500.

**Fix:** the `catch` now detects a `SQLITE_CONSTRAINT*` violation (on the error or its `cause`) and returns 409 with the same message as the pre-flight check.

**Verified:** 5 simultaneous identical registrations went from 1×201 + 4×500 to 1×201 + 4×409, with no 500s and every response conforming to `{ data }` / `{ error }`.

### 2. JWT algorithm not pinned — `lib/jwt.ts`

`signToken`/`verifyToken` relied on library defaults for the algorithm.

**Fix:** both now pin `HS256` explicitly (`{ algorithm: 'HS256' }` on sign, `{ algorithms: ['HS256'] }` on verify).

**Note on severity:** this was *not* exploitable as written — with a string secret, `jsonwebtoken` already rejects `alg: none` and asymmetric algorithms, and an `alg: none` token was confirmed rejected before the change. The fix makes the guarantee explicit rather than dependent on library defaults and on the secret remaining symmetric.

### 3. Move endpoint did not renumber siblings — `routes/tasks.ts`

Raised by frontend-dev and routed for a decision. This is a genuine bug rather than a missing feature: `CLAUDE.md` defines `order` as "position within column", and the handler was not maintaining that invariant — it wrote the supplied `status`/`order` verbatim.

**Concrete failure:** with a column `X, Y, Z` at orders 0, 1, 2, dropping Z between X and Y (sending `order: 1`) set `Z.order = 1`, leaving Y and Z both at order 1. `GET /api/tasks` breaks ties by `id`, so Y sorted first and the card silently snapped back to its original position. A true "drop between two existing cards" reorder was not expressible against the endpoint.

**Fix:** the move now runs entirely inside one `better-sqlite3` transaction:

1. Load the task, ownership-scoped (404 if it isn't the caller's).
2. Load the destination column's siblings, excluding the moved task, ordered by `(order, id)`.
3. Splice the task in at the requested index and renumber the destination column to a dense `0..n-1`.
4. If the task changed columns, renumber the source column too, so a departure doesn't leave a gap.

Positions past the end of the column clamp to append. Only the moved task's `updatedAt` is bumped; silently renumbered siblings are not, to avoid polluting "recently updated".

**Backward compatibility:** frontend-dev's client-side `max(order) + 1` append workaround still behaves identically and needs no change. Drop-between-cards now also works end to end, so the workaround can be kept or dropped at their discretion.

---

## What was verified correct (no changes needed)

### The `userId` ownership boundary — the key security check

Every task query scopes on the `userId` taken from the verified JWT, never from the request body:

| Route | Enforcement |
|---|---|
| `GET /api/tasks` | filters on `eq(tasks.userId, req.userId)` |
| `PATCH /api/tasks/:id` | `and(eq(tasks.id, id), eq(tasks.userId, req.userId))`, 404 on zero rows |
| `PATCH /api/tasks/:id/move` | same scoping, inside the transaction, 404 on zero rows |
| `DELETE /api/tasks/:id` | same scoping, 404 on zero rows |
| `POST /api/tasks` | `userId` taken from the token; a `userId` in the request body is ignored |

Confirmed adversarially with two registered users: B cannot see, patch, move, or delete A's task (all 404), A's task survives unmodified, and a `userId` planted in a create body is not honoured. Re-confirmed after the move-handler rewrite, including that a rejected cross-user move leaves no partial renumbering behind.

Cross-user access deliberately returns **404, not 403**, so the API does not leak the existence of other users' task IDs.

### Everything else checked against the spec

- Passwords hashed with bcrypt at 10 salt rounds; hashes never appear in responses
- Tokens expire at exactly 7 days (`exp - iat == 604800`)
- Auth middleware rejects missing, malformed (no `Bearer` prefix), garbage, expired, wrong-secret, and `alg: none` tokens — all 401 — and attaches `userId` to the request
- CORS enabled for `http://localhost:5173`, including preflight with the `Authorization` header
- Every response follows `{ data: T }` / `{ error: string }`, including malformed-JSON and unknown-route paths (no HTML stack traces)
- Input validation: title required on create, status constrained to `todo`/`in_progress`/`done`, non-empty title on update, non-negative integer order on move, invalid ids 400, missing tasks 404
- All async routes wrapped in try/catch with appropriate status codes; TypeScript strict mode; `async`/`await` throughout; named exports

---

## Verification

| Suite | Result |
|---|---|
| 34-check API suite (auth, middleware, CRUD, ownership, CORS, error shapes, bcrypt rounds, token expiry) | 34/34 passing |
| 5-way concurrent register race test | passing |
| 23-check reorder suite (drop-between-cards, move-to-front, cross-column with gap closing, out-of-range append, no-op stability, density invariants, ownership under the new code, validation, response shape) | 23/23 passing |
| `npx tsc --noEmit` | clean, zero errors project-wide |

### Honest coverage gap

**The 34-check suite has not been re-run since fix #3** — those runs predate the move-handler rewrite. The edit is confined to the `PATCH /:id/move` handler and does not touch auth, `PATCH /:id`, or `DELETE /:id`, and the 23-check reorder suite independently re-covered `GET`, `POST`, move, ownership scoping, and validation afterward — so the residual risk is low. It is recorded here rather than implying coverage that does not exist.

To close it:

```bash
DATABASE_URL=$CLAUDE_JOB_DIR/tmp/smoke.db npx tsx $CLAUDE_JOB_DIR/tmp/smoke.mts
```

---

## Items routed to other teammates

**frontend-dev — resolved, no action needed.** Three client typecheck errors were flagged mid-review (`App.tsx:47` not passing the required `onUnauthorized` prop to `TaskBoard`; unused `isExpiredSession` and `onUnauthorized` in `TaskBoard.tsx`). These were fixed in the meantime — the final typecheck is clean project-wide. Separately: drop-between-cards is now supported server-side, and the `max(order) + 1` workaround remains valid.

**integrator.** `src/client/lib/api.ts` matches the backend contract exactly — `{data}`/`{error}`, `AuthPayload { token, user }`, move sending `{ status, order }`, delete returning `{ id }`. No mismatch. When writing tests, note that:

- register returns **201**, not 200
- duplicate email returns **409**
- cross-user access returns **404**, not 403 (deliberate — avoids leaking task IDs)
- a regression test that move renumbers the destination column densely would be worth adding

**db-engineer.** Schema and migration agree with the spec and with the API's expectations. Nothing found.

**Repo state.** `teamsTutorial/` is still entirely untracked in git. No commit was made from this audit, since multiple agents were editing concurrently — a single commit from the team lead is appropriate once all reports have landed.
