# `src/api/` — Backend Layer

Owned by: Backend Dev. See root `CLAUDE.md` for cross-layer rules and file
ownership boundaries.

## What lives here

| File | Purpose |
|------|---------|
| `index.ts` | Express app: middleware, route mounting, 404 handler, error handler, `app.listen`. |
| `routes/auth.ts` | `POST /api/auth/register`, `POST /api/auth/login`. |
| `routes/tasks.ts` | `GET/POST /api/tasks`, `PATCH /api/tasks/:id`, `PATCH /api/tasks/:id/move`, `DELETE /api/tasks/:id`. |
| `middleware/auth.ts` | `requireAuth` — verifies the `Authorization: Bearer <jwt>` header, attaches `req.userId`/`req.userEmail`. |
| `lib/jwt.ts` | `signToken` / `verifyToken` — thin wrapper over `jsonwebtoken`, HS256, 7-day expiry. |

## How it works

**App setup (`index.ts`).** CORS is locked to `http://localhost:5173` (the
Vite dev server — see root `CLAUDE.md`). `express.json()` parses bodies.
Routes are mounted at `/api/auth` and `/api/tasks`; anything unmatched falls
through to a `404 { error }` handler, and any thrown/rejected error in a
route lands in the final `errorHandler`, which logs it server-side and
returns a generic `{ error }` (500, or the error's own `.status` if set) —
so route handlers never need to worry about uncaught rejections leaking
stack traces to the client.

Start it with `npx tsx watch src/api/index.ts` (`npm run dev:api`) — `tsx
watch` restarts on file change. It listens on `PORT` from `.env`, default
`3001`.

**Auth (`routes/auth.ts`).** Passwords are hashed with `bcrypt` (10 salt
rounds) before insert; `login` compares with `bcrypt.compare`. Both routes
hand-validate the request body (email regex, min 8-char password, non-empty
name) before touching the DB, and `register` also catches a raw SQLite
unique-constraint violation as a fallback in case of a race on the
email-existence check. On success both return `{ data: { token, user } }`
where `user` is a stripped-down public view (no password hash). Tokens are
signed via `lib/jwt.ts` and carry `{ userId, email }`.

**Auth middleware (`middleware/auth.ts`).** `tasksRouter.use(requireAuth)` in
`routes/tasks.ts` means every task route requires a valid bearer token.
Missing/malformed header → `401`; token fails `verifyToken` (bad signature,
expired, wrong payload shape) → `401`. On success it sets `req.userId` so
downstream handlers can scope queries — every task query in `routes/tasks.ts`
filters `WHERE userId = req.userId`, which is what actually enforces that
one user can't read/edit/delete another user's tasks (see
`tests/tasks.test.ts` for the isolation tests).

**Tasks (`routes/tasks.ts`).**
- `GET /` — returns the caller's tasks ordered by status rank
  (`todo` → `in_progress` → `done`), then `order`, then `id`.
- `POST /` — creates a task in the given status (default `todo`), appended
  to the end of that column (`order = max(order in column) + 1`).
- `PATCH /:id` — updates `title`/`description` only; ownership-scoped, 404
  if the task doesn't belong to the caller.
- `PATCH /:id/move` — the most involved handler. Moving a task to position
  `order` within a (possibly new) status column **renumbers that entire
  column** to keep `order` a dense `0..n-1` sequence (insert-and-shift, not
  a sparse/fractional scheme), and if the task changed columns, renumbers
  the *source* column too so it has no gap. Done inside a single
  `db.transaction`.
- `DELETE /:id` — ownership-scoped delete; does not renumber surviving
  siblings' `order` (gaps are allowed, they're just not filled — a later
  move recomputes locally).

All handlers follow the same shape: validate input → `try/catch` → real
errors get logged server-side and turned into a generic `{ error }` message
+ appropriate status code, per the response contract in the root
`CLAUDE.md`.

**Consumers.** `src/client/lib/api.ts` is the only caller of these routes
(via `fetch`, base URL `http://localhost:3001`). Changing a route's request
or response shape is a breaking change for the frontend.

## Gotchas

- `JWT_SECRET` must be set in `.env` or `lib/jwt.ts` throws on first sign/verify
  attempt — there is no fallback secret.
- The `/move` transaction reads and rewrites every sibling row in the
  destination (and source) column on every move — fine at demo scale, would
  need revisiting for large columns.
