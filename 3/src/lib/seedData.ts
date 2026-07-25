import type { Project, Task, TeamMember } from '../types';
import { RANK_GAP } from './ordering';

const SEED_MEMBERS: TeamMember[] = [
  { id: 'alex', name: 'Alex', color: '#2563eb', weeklyCapacity: 8, isPreset: true },
  { id: 'sam', name: 'Sam', color: '#dc2626', weeklyCapacity: 3, isPreset: true },
  { id: 'jordan', name: 'Jordan', color: '#16a34a', weeklyCapacity: 6, isPreset: true },
];

const SEED_PROJECTS: Project[] = [{ id: 'website-redesign', name: 'Website Redesign', color: '#2563eb', isPreset: true }];

function isoOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function createSeedData(): { projects: Project[]; members: TeamMember[]; tasks: Task[] } {
  const tasks: Task[] = [
    {
      id: 'seed-wireframes',
      projectId: 'website-redesign',
      title: 'Draft homepage wireframes',
      description: 'Low-fidelity layout for the new homepage hero and nav.',
      assigneeId: 'alex',
      dueDate: isoOffset(-1),
      priority: 'high',
      points: 5,
      status: 'done',
      order: RANK_GAP,
      createdAt: isoOffset(-9),
      completedAt: isoOffset(-1),
      isPreset: true,
    },
    {
      id: 'seed-content',
      projectId: 'website-redesign',
      title: 'Gather page copy from marketing',
      description: 'Collect final copy for homepage, about, and pricing pages.',
      assigneeId: 'sam',
      dueDate: isoOffset(2),
      priority: 'medium',
      points: 3,
      status: 'in-progress',
      order: RANK_GAP,
      createdAt: isoOffset(-5),
      completedAt: null,
      isPreset: true,
    },
    {
      id: 'seed-nav-component',
      projectId: 'website-redesign',
      title: 'Build responsive nav component',
      description: 'Implement the new nav bar with a mobile hamburger menu.',
      assigneeId: 'jordan',
      dueDate: isoOffset(4),
      priority: 'high',
      points: 8,
      status: 'in-progress',
      order: RANK_GAP * 2,
      createdAt: isoOffset(-3),
      completedAt: null,
      isPreset: true,
    },
    {
      id: 'seed-accessibility',
      projectId: 'website-redesign',
      title: 'Accessibility pass on forms',
      description: 'Check labels, focus order, and contrast on all form pages.',
      assigneeId: null,
      dueDate: isoOffset(7),
      priority: 'low',
      points: 2,
      status: 'todo',
      order: RANK_GAP,
      createdAt: isoOffset(-1),
      completedAt: null,
      isPreset: true,
    },
    {
      id: 'seed-analytics',
      projectId: 'website-redesign',
      title: 'Wire up analytics events',
      description: 'Track CTA clicks and signup conversions on the new pages.',
      assigneeId: 'alex',
      dueDate: isoOffset(10),
      priority: 'medium',
      points: 3,
      status: 'todo',
      order: RANK_GAP * 2,
      createdAt: isoOffset(-1),
      completedAt: null,
      isPreset: true,
    },
    {
      id: 'seed-launch-checklist',
      projectId: 'website-redesign',
      title: 'Write launch checklist',
      description: '',
      assigneeId: null,
      dueDate: null,
      priority: 'low',
      points: 1,
      status: 'todo',
      order: RANK_GAP * 3,
      createdAt: isoOffset(0),
      completedAt: null,
      isPreset: true,
    },
    {
      id: 'seed-copy-review',
      projectId: 'website-redesign',
      title: 'Review competitor site copy',
      description: 'Audit competitor homepages for tone and structure ideas.',
      assigneeId: 'sam',
      dueDate: isoOffset(-2),
      priority: 'low',
      points: 2,
      status: 'done',
      order: RANK_GAP * 2,
      createdAt: isoOffset(-4),
      completedAt: isoOffset(-2),
      isPreset: true,
    },
    {
      id: 'seed-perf-audit',
      projectId: 'website-redesign',
      title: 'Performance audit of current site',
      description: 'Measure load times and identify optimization opportunities before the rebuild.',
      assigneeId: 'jordan',
      dueDate: isoOffset(-5),
      priority: 'medium',
      points: 8,
      status: 'done',
      order: RANK_GAP * 3,
      createdAt: isoOffset(-20),
      completedAt: isoOffset(-5),
      isPreset: true,
    },
  ];

  return { projects: SEED_PROJECTS, members: SEED_MEMBERS, tasks };
}

/**
 * Adds back any built-in demo project/member/task that's missing from the
 * current state (e.g. after "Clear all", or a fresh load with only a partial
 * save), without touching anything already present — including edits made to
 * preset items, and anything the user added themselves.
 */
export function restoreMissingPresets(
  projects: Project[],
  members: TeamMember[],
  tasks: Task[]
): { projects: Project[]; members: TeamMember[]; tasks: Task[] } {
  const fresh = createSeedData();

  const projectIds = new Set(projects.map((p) => p.id));
  const restoredProjects = [...projects, ...fresh.projects.filter((p) => !projectIds.has(p.id))];

  const memberIds = new Set(members.map((m) => m.id));
  const restoredMembers = [...members, ...fresh.members.filter((m) => !memberIds.has(m.id))];

  const taskIds = new Set(tasks.map((t) => t.id));
  const restoredTasks = [...tasks, ...fresh.tasks.filter((t) => !taskIds.has(t.id))];

  return { projects: restoredProjects, members: restoredMembers, tasks: restoredTasks };
}
