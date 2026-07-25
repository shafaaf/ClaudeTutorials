# Team Kanban

Done from: Claude Code Tutorial: Beginner to Advanced in 20 Minutes  by Zinho Automates
https://www.youtube.com/watch?v=ujHXnlSVheI

A small-team project-management app: create projects, add tasks with a title, description, assignee, due date, and priority, and track them on a Kanban board — drag tasks between To Do, In Progress, and Done.

**Live demo:** https://claude.ai/code/artifact/82e162d0-e169-4640-a83f-d8da5bb88140

## Features

- **Projects** — create multiple projects and switch between them from the sidebar; each has its own board
- **Kanban board** — three columns (To Do / In Progress / Done) with drag-and-drop between and within columns (mouse, touch, and keyboard)
- **Tasks** — title, description, assignee, due date, and priority (Low/Medium/High); click a card to edit, or delete it
- **Team members** — a managed list of people with a weekly capacity (in points), assignable to tasks via dropdown; removing a member reassigns their tasks to "Unassigned" instead of deleting them
- **Points** — each task gets a Fibonacci-style difficulty/complexity score (1, 2, 3, 5, 8, 13), shown as a colored pill on the card
- **Search & filters** — filter the board by assignee, priority, or due date (overdue / today / this week / no due date), plus a text search over title and description
- **Workload dashboard** — a separate tab (cross-project) showing each member's assigned points against their capacity (Available / Near capacity / Overloaded), and a list of open tasks projected to miss their due date based on how long similarly-sized tasks have taken to complete in the past
- **Dark mode** — a header toggle cycles System / Light / Dark; System follows your OS color scheme automatically
- **Responsive** — sidebar collapses to a drawer and the board becomes horizontally swipeable on narrower screens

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
npm run test     # run unit tests (drag-and-drop ordering, workload/at-risk analytics)
npm run lint     # lint the codebase
```

## Data & storage

This app has **no backend** — all data (projects, tasks, team members) is stored in the browser's `localStorage`, so it persists across reloads and stays in sync across tabs/windows of the same browser (open two tabs and a change in one appears in the other). It does not sync across different browsers or computers.

The first time you load the app (nothing saved yet), it's seeded with a placeholder project and a handful of tasks. Two buttons in the header manage this data:

- **Reset** — removes any projects, tasks, or team members you've added, but keeps the original built-in demo data
- **Clear all** — wipes everything, including the built-in demo data

## Project structure

```
src/
  types.ts                 # Project, Task, TeamMember, Priority, TaskStatus, etc.
  lib/
    storage.ts              # localStorage-backed state hook, synced across tabs
    seedData.ts              # placeholder project/members/tasks used on first load
    colors.ts                 # color palette for projects/members
    ordering.ts                # fractional-rank helpers for drag-and-drop position
    dates.ts                    # shared ISO-date helpers (today, day math, formatting)
    analytics.ts                 # workload-by-member and at-risk-task calculations
  components/
    Board.tsx                 # DndContext wrapper, column layout
    BoardColumn.tsx            # one droppable column (To Do / In Progress / Done)
    TaskCard.tsx                 # one draggable task card
    TaskFormModal.tsx            # add/edit task form
    AddProjectModal.tsx           # add-project form
    AddMemberModal.tsx             # add-team-member form (name + weekly capacity)
    FilterBar.tsx                   # assignee/priority/due-date/search controls
    Dashboard.tsx                     # workload-by-member + at-risk-tasks view
    ConfirmDialog.tsx                 # generic confirm/cancel modal (used by Reset, Clear all)
    Sidebar.tsx                        # project switcher + team members, with filtering
    Header.tsx                          # top bar: title, Board/Dashboard tabs, Reset/Clear all, add task
  App.tsx                                # top-level state and wiring
```
