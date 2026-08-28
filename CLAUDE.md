# CLAUDE.md — ClaudeTutorials

This is a monorepo of **unrelated, self-contained projects** — not a single application. Each folder has its own language, build system, architecture, and conventions.

## Critical rule

**Before editing code in any subfolder, read that folder's own CLAUDE.md and README.md first.** Those files take precedence over anything written here and describe the actual stack, build commands, and conventions for that specific project.

## Project reference

| Folder | Project | Docs | Purpose |
|--------|---------|------|---------|
| `1/` | Demo Notes API | `1/README.md` | Spring Boot REST API tutorial (no CLAUDE.md) |
| `2/` | Office Chores | `2/README.md`, `2/CLAUDE.md` | React calendar UI tutorial |
| `3/` | Team Kanban | `3/README.md`, `3/CLAUDE.md` | React Kanban + dashboard tutorial |
| `AgentsTutorials/1/` | AI Agent Workspace | `AgentsTutorials/1/CLAUDE.md` | Claude Code agent workspace (no README.md) |
| `teamsTutorial/` | TaskFlow | `teamsTutorial/README.md`, `teamsTutorial/CLAUDE.md`, plus per-layer docs in `src/api/CLAUDE.md`, `src/client/CLAUDE.md`, `src/db/CLAUDE.md` | Full-stack Kanban with auth; multi-agent team tutorial |
| `teamsTutorial2/` | Pro/Con Debate Research Team | `teamsTutorial2/README.md`, `teamsTutorial2/CLAUDE.md` | Claude Code multi-agent orchestration tutorial |

## Recurring patterns (but verify per project)

The React/TypeScript projects (`2/`, `3/`, and `teamsTutorial/src/client/`) tend to share these conventions:
- **Build:** Vite (dev server, type-check, build)
- **Testing:** Vitest for unit tests
- **State:** localStorage-backed, no centralized state library (React Context or direct prop passing)
- **Demo data:** seeded on first load, with Reset (keep demo seed) and Clear All (wipe everything) controls
- **Styling:** plain CSS or Tailwind (check the specific project)
- **No router or runtime state persistence** across browser reload (except localStorage)

**Do not assume these patterns apply everywhere** — `1/` is Java/Spring, `teamsTutorial/src/api` is Express + TypeScript, and the agent workspaces are pure Claude Code projects with different concerns entirely.

## This monorepo structure

- No shared build system or package manager at root
- No root `node_modules`, `target`, or `build/` — each project is standalone
- Each folder is deployable and runnable independently
- When working on one project, ignore the others — the `git` history may mention many projects, but you only need to understand the one you're editing
