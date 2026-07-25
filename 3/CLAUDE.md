# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Team Kanban: a single-page project-management app for small teams — multiple projects, each with a Kanban board (To Do / In Progress / Done), tasks with title/description/assignee/due date/priority/points, and drag-and-drop between columns. A separate Dashboard view shows cross-project team workload (assigned points vs. each member's capacity) and flags tasks at risk of missing their due date based on how long similarly-sized tasks have taken historically. It's a toy/demo app: **no backend**. All data is stored in the browser's `localStorage` (see below), seeded with placeholder data on first load (`src/lib/seedData.ts`).

## Tech stack

- React 19 + TypeScript, built with Vite
- Drag-and-drop: `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`
- Vitest for unit tests
- oxlint for linting
- No router, no state library, no CSS framework (plain CSS in `src/index.css`)

## Key directories

- `src/types.ts` — shared domain types (`Project`, `Task`, `TeamMember`, `Priority`, `TaskStatus`)
- `src/lib/` — framework-free logic and data: fractional-rank drag ordering (`ordering.ts`), workload/at-risk analytics (`analytics.ts`), seed/demo data (`seedData.ts`), color palette (`colors.ts`), shared ISO-date helpers (`dates.ts`), the localStorage hook (`storage.ts`)
- `src/components/` — presentational UI components (`Board`, `BoardColumn`, `TaskCard`, `TaskFormModal`, `Sidebar`, `Header`, `FilterBar`, `Dashboard`); each receives state and callbacks as props and holds no application state of its own (the one exception is dnd-kit's own hooks inside `TaskCard`, which are drag-and-drop UI mechanics, not app state)
- `src/App.tsx` — the single owner of all application state; wires state and handlers into the components above

## Build & test commands

```bash
npm install       # install dependencies
npm run dev       # start Vite dev server (default http://localhost:5173/)
npm run build     # tsc -b (typecheck) && vite build
npm run preview   # preview the production build
npm run lint      # oxlint
npm run test      # vitest run (all tests)
```

Run a single test file or case:

```bash
npx vitest run src/lib/ordering.test.ts
npx vitest run -t "inserts strictly between two neighbors"
```

Test files: `src/lib/ordering.test.ts` (fractional-rank ordering logic) and `src/lib/analytics.test.ts` (workload tiers and at-risk-task estimation).

## Additional documentation

- [.claude/docs/architectural_patterns.md](.claude/docs/architectural_patterns.md) — state ownership, drag-and-drop ordering, project cascade-delete (a deliberate deviation from the sibling app's "remove reassigns" convention), modal-state modeling, and other conventions that recur across multiple files. Read this before adding new state, a new referenced entity, or touching drag-and-drop logic.
