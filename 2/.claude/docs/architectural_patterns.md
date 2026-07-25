# Architectural Patterns

Conventions that recur across this codebase. Follow these when adding or modifying features rather than introducing new patterns.

## Single state owner, props down

All application state (`chores`, `members`, `categories`, `completions`, filter selections, modal visibility) is held in `src/App.tsx:17-25` and passed down as props. There is no context, reducer, or external store. Child components (`CalendarView`, `Sidebar`, `ChoreFormModal`, `Header`) are presentational: they receive data and callback props and call the callbacks to request changes; they never mutate state directly. When adding a new piece of state, add it to `App.tsx` and thread it through props rather than reaching for a new state-management mechanism.

## Nullable foreign-key references, resolved via id→object maps

`Chore.assigneeId` and `Chore.categoryId` (`src/types.ts:29-31`) store an id or `null` — never an embedded object. `null` has a specific meaning: "Unassigned" / "Uncategorized". Components that need the full object build a lookup once with `useMemo` and resolve by id at render time, e.g. `memberById` in `src/components/CalendarView.tsx:37`. Follow this pattern for any new referenced entity instead of duplicating/embedding objects on the `Chore`.

## Remove reassigns, never cascades delete

Deleting a `TeamMember` or `Category` does not delete or hide the chores that reference it. Instead the reference is set back to `null` (`handleRemoveMember` / `handleRemoveCategory` in `src/App.tsx:60-74`), and any active filter pointing at the removed id resets to `'all'`. This mirrors `ON DELETE SET NULL` behavior and is the expected behavior for any future "remove this reference-able thing" feature.

## Recurrence rules are expanded on demand, not stored as instances

A `Chore` stores a `Recurrence` *rule* (frequency + optional `daysOfWeek`/`dayOfMonth`/`endDate`), not individual calendar instances. `expandChore`/`expandChores` (`src/lib/recurrence.ts:47-72`) are pure functions that take a chore and a date range and generate concrete `Occurrence` objects on the fly. `CalendarView` re-runs this expansion inside a `useMemo` whenever the visible date range changes (`datesSet` handler, `src/components/CalendarView.tsx:126-131`). Never persist individual occurrences — always derive them from the rule + range.

## Occurrence identity: `${choreId}::${dateISO}`

Because a single recurring `Chore` produces many occurrences, anything that needs to reference one specific occurrence (not the whole series) uses the composite key `` `${choreId}::${date}` ``. This is used both as the `CompletionMap` key (`src/App.tsx:47-50`) and as the FullCalendar event `id` (`src/components/CalendarView.tsx:49`). Completion state is intentionally decoupled from the `Chore` object itself, stored in a separate `CompletionMap` (`src/types.ts:47-48`), so that editing a recurring series never touches per-occurrence completion state and vice versa.

## Modal state as a discriminated union

`App.tsx` models the add/edit chore modal as one discriminated union, `ModalState` (`src/App.tsx:11-14`): `{mode:'closed'}`, `{mode:'create', date}`, or `{mode:'edit', chore, occurrenceDate}`. This makes invalid combinations (e.g. "edit mode with no chore") unrepresentable, versus separate boolean/nullable flags. Use the same approach for any future modal or multi-shape UI state.

## Sidebar filters: `'all'` sentinel + parallel list structure

Filter state for both assignee and category is typed `string | 'all'` (`src/App.tsx:24-25`). The `Sidebar` (`src/components/Sidebar.tsx`) renders two structurally identical sections — an "Everyone"/"All categories" pseudo-item followed by the real list — one for members, one for categories. If a third filterable entity is added, follow this same duplicated-but-parallel structure rather than trying to generalize it prematurely.

## Colors assigned by index, not stored per-palette-entry

`nextColor(existingCount)` (`src/lib/colors.ts:12-14`) cycles through a fixed palette by the current array length. Both `handleAddMember` (`src/App.tsx:56-58`) and `handleAddCategory` (`src/App.tsx:66-68`) call it the same way. Reuse this helper for any new colored, user-creatable list.

## Dates are ISO strings at rest, local `Date` only for computation

Chore/recurrence dates are stored and passed around as `YYYY-MM-DD` strings (`Chore.startDate`, `Recurrence.endDate`, `Occurrence.date`). `parseISODate`/`formatISODate` (`src/lib/recurrence.ts:3-13`) convert to/from local-time `Date` objects only for the duration of a computation (e.g. inside `expandChore`), specifically constructing dates from y/m/d components rather than via `new Date(isoString)` or `.toISOString()`, to avoid UTC/local timezone off-by-one bugs. Keep this boundary when touching date logic.

## No persistence — seeded in-memory state

There is no backend and no `localStorage`. `src/lib/seedData.ts:createSeedData()` builds the initial `members`/`categories`/`chores`/`completions` fresh on every load, with chore dates computed relative to `new Date()` at call time (e.g. "7 days ago", "1st of this month") so the demo data always looks current. `App.tsx:17` calls it once via `useState(createSeedData)` (lazy initializer, runs once per mount). Any change here should preserve "same shape of data every time, dates relative to today."
