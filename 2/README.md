# Office Chores

#### Claude Code Tutorial for Beginners by Kevin Stratvert
Done from: https://www.youtube.com/watch?v=eMZmDH3T2bY
Notes: https://docs.google.com/document/d/121dFvASh8Xd8rR_YKXWJ2arWKqMQvo2AOR9lKFxRMIg/edit?usp=sharing

A lightweight chore-management app for the office: an Outlook-style calendar of chores, recurring schedules, chore assignment, and categories.

## Features

- **Calendar view** (month / week / day / list) built on FullCalendar
- **Add, edit, and delete chores** — click a date to add one, click an event to edit it
- **Recurring chores** — daily, weekly (pick weekdays), or monthly (day of month, clamped for short months), with an optional end date
- **Assign chores** to team members, and filter the calendar by assignee from the sidebar
- **Categories** (Work, Personal, Family, Maintenance by default) — filter the calendar by category the same way as by assignee; uncategorized is the default for new chores
- **Team members & categories** — add or remove either from the sidebar; removing one reassigns its chores to "Unassigned" / "Uncategorized" instead of deleting them
- **Completion tracking** — check off individual occurrences of a chore (done/undone) without affecting the rest of a recurring series
- **Drag to reschedule** one-time chores directly on the calendar

## Data & storage

This app has **no backend** — all data (chores, team members, categories, completions) is stored in the browser's `localStorage`, so it persists across reloads and stays in sync across tabs/windows of the same browser (open two tabs and a change in one appears in the other). It does not sync across different browsers or computers.

The first time you load the app (nothing saved yet), it's seeded with placeholder data: a few team members, the default categories, and a handful of chores. Two buttons in the header manage this data:

- **Reset** — removes any chores, team members, or categories you've added, but keeps the original built-in demo data
- **Clear all** — wipes everything, including the built-in demo data

## Running locally

Requires [Node.js](https://nodejs.org/) (v20+ recommended).

```bash
npm install
npm run dev
```

Then open the URL Vite prints (defaults to `http://localhost:5173/`).

### Other commands

```bash
npm run build    # type-check and build for production
npm run preview  # preview the production build locally
npm run test     # run unit tests (recurrence logic)
npm run lint     # lint the codebase
```

## Project structure

```
src/
  types.ts               # Chore, TeamMember, Category, Recurrence, etc.
  lib/
    storage.ts             # localStorage-backed state hook, synced across tabs
    seedData.ts           # placeholder team members/categories/chores used on first load
    defaultCategories.ts   # default category list (Work, Personal, Family, Maintenance)
    recurrence.ts          # expands a chore's recurrence rule into concrete dates
    colors.ts              # color palette for team members/categories
  components/
    CalendarView.tsx       # FullCalendar wrapper
    ChoreFormModal.tsx     # add/edit chore form
    AddMemberModal.tsx      # add-team-member form
    AddCategoryModal.tsx    # add-category form
    ConfirmDialog.tsx       # generic confirm/cancel modal (used by Reset, Clear all)
    Sidebar.tsx             # team members + categories, with filtering
    Header.tsx             # top bar: title, Reset/Clear all, add member/category/chore
  App.tsx                  # top-level state and wiring
```
