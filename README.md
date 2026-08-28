# ClaudeTutorials

A collection of independent Claude Code tutorial and practice projects — each self-contained with its own tech stack, dependencies, and documentation. This is a monorepo of unrelated projects, not a single application.

## Projects

| Folder | Project | Tech Stack | Description |
|--------|---------|-----------|-------------|
| [`1/`](1) | Demo Notes API | Spring Boot (Java 17) | CRUD REST API for notes with in-memory storage; minimal Spring Boot example from Baeldung tutorial |
| [`2/`](2) | Office Chores | React 19 + TypeScript + Vite + FullCalendar | Outlook-style calendar app for managing office chores with recurring schedules, team assignment, and categories; localStorage-only, seeded demo data |
| [`3/`](3) | Team Kanban | React 19 + TypeScript + Vite + dnd-kit | Multi-project Kanban board (To Do / In Progress / Done) with workload dashboard showing team capacity and at-risk tasks; localStorage-only |
| [`AgentsTutorials/1/`](AgentsTutorials/1) | AI Agent Workspace | Claude Code | Personal research, content creation, and productivity agent workspace with workflows, output storage, and resources |
| [`teamsTutorial/`](teamsTutorial) | TaskFlow | React + TypeScript + Vite + Tailwind + shadcn/ui (frontend); Express + TypeScript (backend); SQLite + Drizzle ORM (database); JWT auth | Full-stack Kanban task-management app with user authentication, persistent storage, and drag-and-drop. Built as a 4-agent team tutorial (DB Engineer / Backend Dev / Frontend Dev / Integrator) demonstrating strict directory ownership and parallel development workflows |
| [`teamsTutorial2/`](teamsTutorial2) | Pro/Con Debate Research Team | Claude Code subagents | Multi-agent orchestration tutorial: two partisan subagents research a topic from opposite angles, rebut each other, and the main agent synthesizes a balanced final report |

Each project's **own README and CLAUDE.md files** contain the full setup instructions, architecture details, build commands, and coding conventions. **Read those first** before editing code in any subfolder — they take precedence over any root-level guidance.

## Getting started

Choose a project from the table above, then:

```bash
cd <project-folder>
# See that folder's README.md for setup instructions
```

Most of the React/TypeScript projects follow similar patterns (Vite, Vitest, localStorage-backed state, seed data with Reset/Clear all controls) — but **check each project's own CLAUDE.md before assuming**.

## Other directories

- `backend-practise/` — in-progress (no docs yet)
- `projects/personal-assistant/` — legacy scratch (no active source)
