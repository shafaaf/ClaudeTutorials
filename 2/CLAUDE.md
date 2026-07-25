# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Office Chores: a single-page, Outlook-style calendar app for managing office chores — recurring schedules, team member assignment, and categories. It's a toy/demo app: **no backend, no persistence**. All data lives in memory and resets to seeded placeholder data on every page load (`src/lib/seedData.ts`).

## Tech stack

- React 19 + TypeScript, built with Vite
- Calendar UI: FullCalendar (`@fullcalendar/react` + daygrid/timegrid/list/interaction plugins)
- Vitest for unit tests
- oxlint for linting
- No router, no state library, no CSS framework (plain CSS in `src/index.css`)

## Key directories

- `src/types.ts` — shared domain types (`Chore`, `TeamMember`, `Category`, `Recurrence`, `Occurrence`, `CompletionMap`)
- `src/lib/` — framework-free logic and data: recurrence expansion (`recurrence.ts`), seed/demo data (`seedData.ts`, `defaultCategories.ts`), color palette (`colors.ts`)
- `src/components/` — presentational UI components (`CalendarView`, `ChoreFormModal`, `Sidebar`, `Header`); each receives state and callbacks as props and holds no application state of its own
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
npx vitest run src/lib/recurrence.test.ts
npx vitest run -t "clamps a monthly recurrence"
```

There is currently one test file: `src/lib/recurrence.test.ts`, covering the recurrence-expansion logic in `src/lib/recurrence.ts`.

## Additional documentation

- [.claude/docs/architectural_patterns.md](.claude/docs/architectural_patterns.md) — state ownership, the recurrence-expansion model, occurrence identity, modal-state modeling, and other conventions that recur across multiple files. Read this before adding new state, a new referenced entity (like members/categories), or new date/recurrence logic.
