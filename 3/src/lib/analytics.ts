import { addDaysISO, daysBetween } from './dates';
import { pointsTier } from '../types';
import type { Priority, Task, TeamMember } from '../types';

export type WorkloadTier = 'available' | 'near-capacity' | 'overloaded';

export type MemberWorkload = {
  member: TeamMember;
  openTaskCount: number;
  assignedPoints: number;
  capacity: number;
  /** assignedPoints / capacity; 0 when nothing is assigned to a 0-capacity member. */
  utilization: number;
  tier: WorkloadTier;
};

/**
 * Workload for every member, across ALL open (non-'done') tasks regardless
 * of project — sorted most-loaded first. Capacity is each member's own
 * `weeklyCapacity`, editable from the dashboard.
 */
export function computeMemberWorkloads(tasks: Task[], members: TeamMember[]): MemberWorkload[] {
  return members
    .map((member) => {
      const openTasks = tasks.filter((t) => t.assigneeId === member.id && t.status !== 'done');
      const assignedPoints = openTasks.reduce((sum, t) => sum + t.points, 0);
      const capacity = member.weeklyCapacity;
      const utilization = capacity > 0 ? assignedPoints / capacity : assignedPoints > 0 ? Infinity : 0;
      const tier: WorkloadTier = utilization > 1 ? 'overloaded' : utilization >= 0.8 ? 'near-capacity' : 'available';
      return { member, openTaskCount: openTasks.length, assignedPoints, capacity, utilization, tier };
    })
    .sort((a, b) => b.utilization - a.utilization);
}

/** Average days from createdAt to completedAt for done tasks with exactly `points`. */
function historicalDurationForPoints(tasks: Task[], points: number): number | null {
  const samples = tasks
    .filter((t) => t.status === 'done' && t.completedAt && t.points === points)
    .map((t) => daysBetween(t.createdAt, t.completedAt as string));
  if (samples.length === 0) return null;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

/** Same, but bucketed by the low/medium/high complexity tier instead of exact points. */
function historicalDurationForTier(tasks: Task[], tier: Priority): number | null {
  const samples = tasks
    .filter((t) => t.status === 'done' && t.completedAt && pointsTier(t.points) === tier)
    .map((t) => daysBetween(t.createdAt, t.completedAt as string));
  if (samples.length === 0) return null;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

export type DurationEstimate = {
  days: number;
  /** Which fallback level produced the estimate — surfaced in the UI. */
  basis: 'exact' | 'tier' | 'fallback';
};

/**
 * How long a task with `points` complexity is expected to take, based on how
 * long *similar* past tasks took: same points value first, then the broader
 * complexity tier, then a flat "1 day per point" assumption when there's no
 * completed-task history yet at all.
 */
export function estimateDurationDays(tasks: Task[], points: number): DurationEstimate {
  const exact = historicalDurationForPoints(tasks, points);
  if (exact !== null) return { days: exact, basis: 'exact' };

  const tier = historicalDurationForTier(tasks, pointsTier(points));
  if (tier !== null) return { days: tier, basis: 'tier' };

  return { days: Math.max(1, points), basis: 'fallback' };
}

export type AtRiskTask = {
  task: Task;
  estimate: DurationEstimate;
  expectedCompletionDate: string;
  /** How many days past the due date the projected finish date lands. */
  daysOverBudget: number;
};

/**
 * Flags open tasks (not already overdue — that's a separate, simpler signal
 * shown directly on the card) whose due date is projected to be missed:
 * createdAt + the estimated duration for similarly-sized tasks lands after
 * the due date.
 */
export function computeAtRiskTasks(tasks: Task[], todayISO: string): AtRiskTask[] {
  const results: AtRiskTask[] = [];

  for (const task of tasks) {
    if (task.status === 'done' || !task.dueDate) continue;
    if (task.dueDate < todayISO) continue; // already overdue, not merely "at risk"

    const estimate = estimateDurationDays(tasks, task.points);
    const expectedCompletionDate = addDaysISO(task.createdAt, Math.ceil(estimate.days));
    if (expectedCompletionDate > task.dueDate) {
      results.push({
        task,
        estimate,
        expectedCompletionDate,
        daysOverBudget: daysBetween(task.dueDate, expectedCompletionDate),
      });
    }
  }

  return results.sort((a, b) => b.daysOverBudget - a.daysOverBudget);
}
