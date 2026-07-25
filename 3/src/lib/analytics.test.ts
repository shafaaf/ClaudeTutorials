import { describe, expect, it } from 'vitest';
import { computeAtRiskTasks, computeMemberWorkloads, estimateDurationDays } from './analytics';
import type { Task, TeamMember } from '../types';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: overrides.id ?? 'task',
    projectId: 'p1',
    title: 'Task',
    description: '',
    assigneeId: null,
    dueDate: null,
    priority: 'medium',
    points: 3,
    status: 'todo',
    order: 1000,
    createdAt: '2026-01-01',
    completedAt: null,
    isPreset: false,
    ...overrides,
  };
}

function makeMember(overrides: Partial<TeamMember>): TeamMember {
  return {
    id: overrides.id ?? 'm1',
    name: 'Member',
    color: '#000',
    weeklyCapacity: 8,
    isPreset: false,
    ...overrides,
  };
}

describe('estimateDurationDays', () => {
  it('uses the exact-points historical average when available', () => {
    const tasks = [
      makeTask({ id: 'a', points: 5, status: 'done', createdAt: '2026-01-01', completedAt: '2026-01-05' }),
      makeTask({ id: 'b', points: 5, status: 'done', createdAt: '2026-01-01', completedAt: '2026-01-09' }),
    ];
    const result = estimateDurationDays(tasks, 5);
    expect(result.basis).toBe('exact');
    expect(result.days).toBe(6); // average of 4 and 8
  });

  it('falls back to the complexity tier when there is no exact-points sample', () => {
    const tasks = [
      makeTask({ id: 'a', points: 3, status: 'done', createdAt: '2026-01-01', completedAt: '2026-01-05' }), // medium tier, 4 days
    ];
    const result = estimateDurationDays(tasks, 5); // also medium tier
    expect(result.basis).toBe('tier');
    expect(result.days).toBe(4);
  });

  it('falls back to a flat 1-day-per-point estimate with no history at all', () => {
    const result = estimateDurationDays([], 5);
    expect(result.basis).toBe('fallback');
    expect(result.days).toBe(5);
  });

  it('never estimates less than 1 day even for 0-point tasks', () => {
    const result = estimateDurationDays([], 0);
    expect(result.days).toBe(1);
  });
});

describe('computeAtRiskTasks', () => {
  it('flags a task projected to finish after its due date', () => {
    const tasks = [
      // historical: 5-point tasks take 10 days
      makeTask({ id: 'history', points: 5, status: 'done', createdAt: '2026-01-01', completedAt: '2026-01-11' }),
      // open task started 2026-02-01, due only 5 days later — not enough time at the historical pace
      makeTask({ id: 'open', points: 5, status: 'in-progress', createdAt: '2026-02-01', dueDate: '2026-02-06' }),
    ];
    const atRisk = computeAtRiskTasks(tasks, '2026-02-02');
    expect(atRisk).toHaveLength(1);
    expect(atRisk[0].task.id).toBe('open');
    expect(atRisk[0].expectedCompletionDate).toBe('2026-02-11');
    expect(atRisk[0].daysOverBudget).toBe(5);
  });

  it('does not flag a task with plenty of runway', () => {
    const tasks = [
      makeTask({ id: 'history', points: 2, status: 'done', createdAt: '2026-01-01', completedAt: '2026-01-03' }),
      makeTask({ id: 'open', points: 2, status: 'todo', createdAt: '2026-02-01', dueDate: '2026-03-01' }),
    ];
    expect(computeAtRiskTasks(tasks, '2026-02-02')).toHaveLength(0);
  });

  it('skips tasks with no due date', () => {
    const tasks = [makeTask({ id: 'open', points: 13, status: 'todo', createdAt: '2026-01-01', dueDate: null })];
    expect(computeAtRiskTasks(tasks, '2026-01-02')).toHaveLength(0);
  });

  it('skips tasks already overdue (a separate, simpler signal)', () => {
    const tasks = [
      makeTask({ id: 'open', points: 13, status: 'todo', createdAt: '2026-01-01', dueDate: '2026-01-05' }),
    ];
    expect(computeAtRiskTasks(tasks, '2026-01-10')).toHaveLength(0);
  });

  it('skips done tasks', () => {
    const tasks = [
      makeTask({
        id: 'done',
        points: 13,
        status: 'done',
        createdAt: '2026-01-01',
        completedAt: '2026-01-30',
        dueDate: '2026-01-05',
      }),
    ];
    expect(computeAtRiskTasks(tasks, '2026-01-10')).toHaveLength(0);
  });
});

describe('computeMemberWorkloads', () => {
  it('sums only open tasks assigned to each member and buckets by tier', () => {
    const members = [makeMember({ id: 'available', weeklyCapacity: 10 }), makeMember({ id: 'overloaded', weeklyCapacity: 4 })];
    const tasks = [
      makeTask({ id: 't1', assigneeId: 'available', points: 3, status: 'todo' }),
      makeTask({ id: 't2', assigneeId: 'available', points: 100, status: 'done' }), // done — excluded
      makeTask({ id: 't3', assigneeId: 'overloaded', points: 8, status: 'in-progress' }),
      makeTask({ id: 't4', assigneeId: 'someone-else', points: 5, status: 'todo' }),
    ];

    const workloads = computeMemberWorkloads(tasks, members);
    const byId = new Map(workloads.map((w) => [w.member.id, w]));

    expect(byId.get('available')!.assignedPoints).toBe(3);
    expect(byId.get('available')!.tier).toBe('available');
    expect(byId.get('overloaded')!.assignedPoints).toBe(8);
    expect(byId.get('overloaded')!.tier).toBe('overloaded');
  });

  it('sorts most-utilized first', () => {
    const members = [makeMember({ id: 'low', weeklyCapacity: 10 }), makeMember({ id: 'high', weeklyCapacity: 2 })];
    const tasks = [
      makeTask({ id: 't1', assigneeId: 'low', points: 1, status: 'todo' }),
      makeTask({ id: 't2', assigneeId: 'high', points: 5, status: 'todo' }),
    ];
    const workloads = computeMemberWorkloads(tasks, members);
    expect(workloads[0].member.id).toBe('high');
  });
});
