# Architectural Patterns

Conventions that recur across this codebase. Follow these when adding or modifying features rather than introducing new patterns.

## Single state owner, props down

All application state (`projects`, `members`, `tasks`, `activeProjectId`, filter selections, modal visibility) is held in `src/App.tsx` and passed down as props. There is no context, reducer, or external store. Child components (`Board`, `BoardColumn`, `TaskCard`, `Sidebar`, `Header`, `TaskFormModal`) are presentational: they receive data and callback props and call the callbacks to request changes; they never mutate application state directly. The one exception is `TaskCard`, which calls dnd-kit's `useSortable` itself — that's drag-and-drop UI mechanics (transform/transition/listeners), not application state, and the actual state mutation on drop still happens in `App.tsx`'s `handleDragEnd`. When adding a new piece of state, add it to `App.tsx` and thread it through props rather than reaching for a new state-management mechanism.

## Nullable foreign-key references, resolved via id→object maps

`Task.assigneeId` (`src/types.ts`) stores an id or `null` — never an embedded object; `null` means "Unassigned". Components that need the full object build a lookup once with `useMemo` and resolve by id at render time (`membersById` in `src/App.tsx`, passed down to `Board`/`BoardColumn`/`TaskCard`). Follow this pattern for any new referenced entity instead of duplicating/embedding objects on `Task`.

`Task.projectId`, by contrast, is a **required** (non-nullable) foreign key — see the cascade-delete section below for why that changes the removal behavior.

## Drag-and-drop: status + a separate manual `order`, not array position

A task's column is its `status: TaskStatus` field; its position *within* that column is a separate `order: number` — a sparse integer rank, not an array index. `lib/ordering.ts` computes a new rank by averaging the two neighbors the task was dropped between (`computeOrder`), so moving one card only requires updating that one task's row, never renumbering its siblings. `App.tsx`'s `handleDragEnd` resolves the drop target (either another task's status, or the column id itself if dropped on empty space), gathers the sibling tasks in that `(projectId, status)` bucket sorted by `order`, and calls `computeOrder` to get the new rank. A defensive `renumberColumn` exists in `lib/ordering.ts` for the rare case two ranks converge, but is not wired into normal drag handling — call it manually if `needsRenumber` is ever observed to return true in practice. When adding any new draggable/reorderable list, follow this same status-plus-sparse-rank pattern rather than relying on array order.

## Project deletion cascades; member removal reassigns

Removing a `TeamMember` does **not** delete the tasks that reference it — the reference is set back to `null` (`handleRemoveMember` in `src/App.tsx`), and the assignee filter resets to `'all'` if it was pointing at the removed member. This mirrors `ON DELETE SET NULL`.

Removing a `Project`, however, **cascades and deletes its tasks** (`handleRemoveProject`) — a deliberate deviation from the reassign-not-cascade convention above. This is because `projectId` is a required FK: there is no "Unassigned project" concept the way there's an "Unassigned" member, so a task cannot be left dangling with a `null` project. `handleRemoveProject` also repoints `activeProjectId` to another remaining project, or `null` if none are left, in which case `App.tsx` renders an empty state instead of assuming a project exists. Any future required (non-nullable) FK should follow this cascade pattern; any future nullable FK should follow the reassign-to-`null` pattern above.

## Modal state as a discriminated union

`App.tsx` models the add/edit task modal as one discriminated union, `ModalState`: `{mode:'closed'}`, `{mode:'create', status}`, or `{mode:'edit', task}`. This makes invalid combinations (e.g. "edit mode with no task") unrepresentable, versus separate boolean/nullable flags. Use the same approach for any future modal or multi-shape UI state. The Reset/Clear-all confirmation follows the same idea with a simpler union, `confirmAction: 'reset' | 'clearAll' | null`, rendering one of two `ConfirmDialog`s.

## Sidebar assignee filter: `'all'` / `'unassigned'` sentinels

Filter state for assignee is typed `AssigneeFilter` (`src/types.ts`: a member id, `'all'`, or `'unassigned'`) and rendered in `Sidebar` as an "Everyone" pseudo-item, the real member list, then an "Unassigned" pseudo-item. Priority and due-date filters (`PriorityFilter`, `DueFilter`) live in `FilterBar` instead and follow the same `'all'`-sentinel idea without the extra "unassigned"-style pseudo-item, since there's no equivalent null state for those fields. Filter state is plain (unpersisted) `useState` in `App.tsx`, not `useLocalStorageState` — filters describe "what you're looking at right now," not data, so they intentionally don't survive a reload. They do, however, persist across a project switch (switching projects does not reset filters), matching the expectation that "show me high-priority tasks" should keep applying as you move between boards.

## Colors assigned by index, not stored per-palette-entry

`nextColor(existingCount)` (`src/lib/colors.ts`) cycles through a fixed palette by the current array length. Both `handleAddProject` and `handleAddMember` (`src/App.tsx`) call it the same way, and both mark the new item `isPreset: false` (see below). Reuse this helper for any new colored, user-creatable list.

## Dates are ISO strings at rest, local `Date` only for computation

`Task.dueDate` is stored as a `YYYY-MM-DD` string or `null`. Due-date filter buckets (`overdue`/`today`/`week`) in `App.tsx` construct today's date and the end of the week via y/m/d components (`isoDate(new Date())`), never via `new Date(isoString)` or `.toISOString()`, to avoid UTC/local timezone off-by-one bugs. Keep this boundary when touching date logic — including `TaskCard`'s overdue check and due-date formatting.

## Manual theme override via `data-theme`, CSS custom properties do the rest

`theme: 'light' | 'dark' | 'system'` (`src/types.ts`) is persisted with `useLocalStorageState` like the data slices, but it's a UI preference, not application data — it's deliberately left untouched by `performReset`/`performClearAll`, the same way `sidebarOpen` (plain `useState`) isn't reset either. `App.tsx` reflects it to the DOM with a `useEffect` that sets `document.documentElement.dataset.theme` (or removes the attribute for `'system'`). All theme-dependent colors in `src/index.css` are CSS custom properties (`--color-*`) defined three times: once on `:root` (light defaults), once inside `@media (prefers-color-scheme: dark)` (used when `theme === 'system'` and the OS prefers dark), and once each under `:root[data-theme='dark']` / `:root[data-theme='light']` (an explicit user choice, which wins over the media query because an attribute-qualified `:root` selector is more specific than a plain one). Adding a new themed color means adding one variable to all three blocks, not writing per-component dark-mode overrides.

## Workload/at-risk analytics: derived, cross-project, in `lib/analytics.ts`

The Dashboard view (`src/components/Dashboard.tsx`) needs data that spans *every* project, unlike the Board (which only ever sees `activeProjectId`'s tasks). Rather than teaching components to filter by project themselves, `App.tsx` computes `workloads` (`computeMemberWorkloads`) and `atRiskTasks` (`computeAtRiskTasks`) from the full, unfiltered `tasks`/`members` arrays via `useMemo`, and passes the *results* down — Dashboard never sees raw tasks or does its own cross-project filtering. `lib/analytics.ts` is framework-free, pure-function logic (same spirit as `lib/ordering.ts`), unit-tested in `analytics.test.ts`.

Two pieces of task history power this and exist *only* for it: `Task.createdAt` (set once, at creation) and `Task.completedAt` (set the moment `status` becomes `'done'`, cleared if reopened). Both `handleSaveTask` and `handleDragEnd` in `App.tsx` independently normalize `completedAt` from `status` on every write (`completedAt: status === 'done' ? (completedAt ?? todayISO()) : null`) — this is intentionally duplicated in both places rather than factored into a shared "transition status" helper, because they're the only two places status ever changes and the rule is a one-liner.

"How long similar tasks have taken" (`estimateDurationDays`) is a three-level fallback, cheapest/most-specific first: (1) the average `completedAt − createdAt` for **done** tasks with the exact same `points` value; (2) if none exist yet, the same average bucketed by `pointsTier` (low/medium/high) instead; (3) if there's no completed-task history at all, a flat "1 day per point" assumption. The estimate's `basis` (`'exact' | 'tier' | 'fallback'`) is surfaced in the Dashboard UI so a fresh install with little history doesn't silently claim false precision. A task is "at risk" when `createdAt + estimated duration` lands after its due date — but only while it *isn't already overdue*, since that's a separate, simpler signal already shown directly on the `TaskCard`.

## Workload capacity is per-member, editable inline, not reset by Reset/Clear all

`TeamMember.weeklyCapacity` (`src/types.ts`, default `DEFAULT_CAPACITY`) is set when a member is added (`AddMemberModal`) and editable directly from the Dashboard's workload row (`onUpdateCapacity` → `handleUpdateMemberCapacity` in `App.tsx`) rather than through a dedicated "edit member" modal — there isn't one, and adding one just for this one field would be overkill. Utilization (`assignedPoints / capacity`) buckets into three tiers — `available` (<80%), `near-capacity` (80–100%), `overloaded` (>100%) — the same `low/medium/high`-style three-way split used elsewhere (priority, points), just with different thresholds and labels since "overloaded" isn't a fixed point value the way priority/points are.

## No backend — localStorage-backed state, synced across tabs

There is no backend/server. `useLocalStorageState` (`src/lib/storage.ts`) is a drop-in replacement for `useState` that persists to `localStorage` on every change and also listens for the `storage` event so other open tabs/windows pick up changes live (that event only fires in tabs *other than* the one that wrote the change, so there's no feedback loop). `App.tsx` uses it for `projects`/`members`/`tasks`/`activeProjectId`. The very first load (nothing in `localStorage` yet) falls back to `src/lib/seedData.ts:createSeedData()`, called once via `useState(createSeedData)` (lazy initializer). After that first write, subsequent loads/tabs read whatever is actually in `localStorage`, not fresh seed data — a `restoreMissingPresets` safety net (see below) still runs on every mount to patch in anything a prior "Clear all" removed.

## `isPreset` marks built-in vs. user-added data

`Project`, `TeamMember`, and `Task` all carry an `isPreset: boolean` (`src/types.ts`). Everything produced by `createSeedData()` is `isPreset: true`; anything created via `handleAddProject`/`handleAddMember`/`TaskFormModal` create-mode is `isPreset: false`. This is what lets "Reset" (`performReset` in `src/App.tsx`) distinguish "discard what the user added" from "discard everything" (`performClearAll`): Reset filters each list down to `isPreset` entries (keeping any edits made to those preset items), drops any preset task whose project didn't survive (a project-cascade edge case — see above), and nulls out any `assigneeId` left dangling by a removed non-preset member. Any new user-creatable, preset-seeded entity should follow this same `isPreset` convention rather than inventing a different "is this mine" signal.
