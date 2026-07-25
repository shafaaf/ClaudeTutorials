export type Priority = 'low' | 'medium' | 'high';

export type TaskStatus = 'todo' | 'in-progress' | 'done';

export type Project = {
  id: string;
  name: string;
  color: string;
  /** True for built-in demo data; used by "Reset" to know what to keep. */
  isPreset: boolean;
};

export type TeamMember = {
  id: string;
  name: string;
  color: string;
  /** Rough weekly capacity, in the same points scale as Task.points. */
  weeklyCapacity: number;
  isPreset: boolean;
};

export const DEFAULT_CAPACITY = 8;

export type Task = {
  id: string;
  /** Required FK — a task cannot exist without a project. */
  projectId: string;
  title: string;
  description: string;
  /** Nullable FK — null means Unassigned. */
  assigneeId: string | null;
  /** ISO YYYY-MM-DD, or null for no due date. */
  dueDate: string | null;
  priority: Priority;
  /** Difficulty/complexity estimate, Fibonacci-style story points. */
  points: number;
  status: TaskStatus;
  /** ISO YYYY-MM-DD, set once at creation and never changed afterward. */
  createdAt: string;
  /**
   * ISO YYYY-MM-DD, set when `status` transitions to 'done' and cleared if
   * the task is reopened. `null` while the task is still open.
   */
  completedAt: string | null;
  /**
   * Manual sort rank within this task's (projectId, status) bucket. Sparse
   * integers (step RANK_GAP) so most inserts/reorders don't require
   * renumbering siblings — see lib/ordering.ts.
   */
  order: number;
  isPreset: boolean;
};

export type Theme = 'light' | 'dark' | 'system';

/** Sidebar/filter-bar sentinel, parallel to project 2's AssigneeFilter. */
export type AssigneeFilter = string | 'all' | 'unassigned';
export type PriorityFilter = Priority | 'all';
export type DueFilter = 'all' | 'overdue' | 'today' | 'week' | 'none';

export const STATUS_COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'To Do' },
  { status: 'in-progress', label: 'In Progress' },
  { status: 'done', label: 'Done' },
];

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

/** Fibonacci-style scale for estimating task difficulty/complexity. */
export const POINTS_OPTIONS = [1, 2, 3, 5, 8, 13] as const;

/** Buckets points into the same low/medium/high color language as Priority. */
export function pointsTier(points: number): Priority {
  if (points <= 2) return 'low';
  if (points <= 5) return 'medium';
  return 'high';
}
