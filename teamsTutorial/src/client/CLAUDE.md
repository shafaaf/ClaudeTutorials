# `src/client/` — Frontend Layer

Owned by: Frontend Dev. See root `CLAUDE.md` for cross-layer rules and file
ownership boundaries. `lib/api.ts` is the one exception — it's owned by the
Integrator, not the Frontend Dev (see root ownership table).

## What lives here

| File | Purpose |
|------|---------|
| `main.tsx` | Vite/React entry point — mounts `<App />` into `#root`. |
| `App.tsx` | Top-level shell: switches between auth screen and the board based on session state. |
| `hooks/useAuth.ts` | Session state — login/register/logout, persisted to `localStorage`. |
| `lib/api.ts` | `fetch` wrapper for every backend call; owned by Integrator. |
| `components/LoginForm.tsx`, `RegisterForm.tsx` | Auth forms. |
| `components/TaskBoard.tsx` | Loads tasks, owns drag-and-drop state, orchestrates create/delete/move. |
| `components/KanbanColumn.tsx` | One status column; renders drop-zone handlers + its `TaskCard`s. |
| `components/TaskCard.tsx` | A single draggable task card. |
| `styles/globals.css` | Tailwind v4 entry. |
| `vite.config.ts` | Vite config — React plugin + Tailwind plugin. |

## How it works

**Bootstrapping.** `index.html` → `main.tsx` → `<App />`, standard Vite/React
setup, `StrictMode` on.

**Session (`hooks/useAuth.ts`).** There's no context provider — `App.tsx`
calls `useAuth()` once and passes `token`/`user`/`logout` down as props. A
session is `{ token, user }`, persisted under `localStorage` keys
`taskflow.token` / `taskflow.user`, and rehydrated synchronously on mount
(`useState(readSession)`) so a page refresh doesn't flash the login screen.
`login`/`register` call the matching `lib/api.ts` function and persist the
result; there's no token refresh — a 7-day JWT expiry (set server-side, see
`src/api/CLAUDE.md`) eventually forces a re-login.

**Routing between screens (`App.tsx`).** Not a router — just a conditional.
No `token` → render `LoginForm`/`RegisterForm` (toggled by local
`authView` state). Has a `token` → render the board + header with logout.

**API access (`lib/api.ts`).** Every backend call funnels through a single
`request<T>()` helper: sets `Authorization: Bearer <token>` when a token is
passed, JSON-encodes the body, and unwraps the `{ data }` / `{ error }`
envelope the backend always returns (see root `CLAUDE.md` response
contract). A network failure (backend not running) is caught and rethrown as
`ApiError` with `status: 0` and a "Is the API running?" message — that's the
error you'll see surface in the UI if you stop the backend mid-session.
`API_BASE_URL` is hardcoded to `http://localhost:3001`.

**Board (`components/TaskBoard.tsx`).** On mount, fetches all of the caller's
tasks once (`getTasks`) and holds them in local state — no polling, no
websocket, so changes made elsewhere (another tab, another user) aren't
reflected until reload. A `401` from any call is treated as "session
expired": it calls `onUnauthorized` (→ `App.tsx`'s `logout`) rather than
showing an inline error.

Create and delete are **optimistic**: delete removes the task from local
state immediately and rolls back if the API call fails; create waits for the
server response (needs the server-assigned `id`/`order`) then appends it.

**Drag-and-drop.** Implemented with the native HTML5 DnD API (`draggable`,
`onDragStart/Over/Leave/Drop`), no external library. The dragged task's id is
carried in `dataTransfer` (custom MIME type + `text/plain` fallback) rather
than trusted from component state alone, because Firefox requires data to be
attached to start a drag. `handleDragLeave` filters out the spurious
`dragleave` that fires when the pointer crosses onto a child card (would
otherwise flicker the drop-target highlight). A drop is **optimistic**: local
state updates immediately (computing the new `order` as
`max(order in destination column) + 1`, since the API never auto-renumbers
on create), then calls `moveTask`; on failure, state rolls back to the
pre-drop snapshot and an inline error is shown (unless it was a 401, per
above).

**Styling.** Tailwind v4 utility classes inline in JSX, no CSS modules or
styled-components. No shadcn/ui components are actually wired in yet despite
being listed in the root stack — components are hand-rolled Tailwind markup.

## Gotchas

- `API_BASE_URL` is a hardcoded constant, not an env var — pointing the
  frontend at a different backend host means editing `lib/api.ts` directly.
- Board state is fetched once per mount; there's no cache invalidation or
  refetch-on-focus, so a second browser tab with the same account will show
  stale data until refreshed.
- Optimistic drag-and-drop can visually settle in a slightly different
  `order` than the server computes (server response overwrites local state
  once it lands) — expected, not a bug.
